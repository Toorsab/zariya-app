-- accepted_at: precise "when did this booking actually get accepted"
-- timestamp. batch_started_at tracks something adjacent but not identical
-- (when the CURRENT batch was broadcast, per the design doc's own field
-- definition) — reusing it for the movement-reminder math would be off by
-- up to worker_offer_batch_wait_minutes. Cheap and safe to add a proper
-- column instead of approximating.
ALTER TABLE public.bookings ADD COLUMN accepted_at timestamptz;

-- accept_booking_offer() now also stamps accepted_at on a successful win.
CREATE OR REPLACE FUNCTION public.accept_booking_offer(p_booking_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _worker_id uuid := auth.uid();
  _updated_id uuid;
BEGIN
  IF _worker_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.booking_offers
    WHERE booking_id = p_booking_id AND worker_id = _worker_id AND status = 'pending'
  ) THEN
    RETURN jsonb_build_object('won', false, 'reason', 'no_pending_offer');
  END IF;

  PERFORM set_config('app.accepting_offer', 'on', true);

  UPDATE public.bookings
  SET worker_id = _worker_id, status = 'accepted', accepted_at = now()
  WHERE id = p_booking_id AND worker_id IS NULL
  RETURNING id INTO _updated_id;

  PERFORM set_config('app.accepting_offer', 'off', true);

  IF _updated_id IS NULL THEN
    UPDATE public.booking_offers
    SET status = 'expired', responded_at = now()
    WHERE booking_id = p_booking_id AND worker_id = _worker_id AND status = 'pending';
    RETURN jsonb_build_object('won', false, 'reason', 'already_taken');
  END IF;

  UPDATE public.booking_offers
  SET status = CASE WHEN worker_id = _worker_id THEN 'accepted' ELSE 'expired' END,
      responded_at = now()
  WHERE booking_id = p_booking_id AND status = 'pending';

  RETURN jsonb_build_object('won', true);
END;
$function$;

-- restrict_booking_update_fields needs to allow accepted_at to change
-- alongside worker_id/status during a legitimate accept — otherwise the
-- offer-acceptance branch's own column allowlist would reject this UPDATE.
CREATE OR REPLACE FUNCTION public.restrict_booking_update_fields()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _is_admin boolean;
  _accepting_offer boolean := coalesce(current_setting('app.accepting_offer', true), 'off') = 'on';
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND (role = 'admin' OR is_admin = true)
  ) INTO _is_admin;

  IF _is_admin THEN
    RETURN NEW;
  END IF;

  IF OLD.worker_id IS NULL THEN
    IF _accepting_offer THEN
      IF NEW.worker_id IS DISTINCT FROM auth.uid()
        OR NEW.status IS DISTINCT FROM 'accepted'
        OR NEW.customer_id  IS DISTINCT FROM OLD.customer_id
        OR NEW.price        IS DISTINCT FROM OLD.price
        OR NEW.address      IS DISTINCT FROM OLD.address
        OR NEW.address_lat  IS DISTINCT FROM OLD.address_lat
        OR NEW.address_lng  IS DISTINCT FROM OLD.address_lng
        OR NEW.description  IS DISTINCT FROM OLD.description
      THEN
        RAISE EXCEPTION 'Invalid offer-acceptance update' USING ERRCODE = '42501';
      END IF;
      RETURN NEW;
    ELSIF auth.uid() IS DISTINCT FROM OLD.customer_id THEN
      RAISE EXCEPTION 'Cannot update an unassigned booking directly' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF auth.uid() = OLD.worker_id THEN
    IF NEW.customer_id     IS DISTINCT FROM OLD.customer_id
      OR NEW.worker_id      IS DISTINCT FROM OLD.worker_id
      OR NEW.price          IS DISTINCT FROM OLD.price
      OR NEW.address        IS DISTINCT FROM OLD.address
      OR NEW.address_lat    IS DISTINCT FROM OLD.address_lat
      OR NEW.address_lng    IS DISTINCT FROM OLD.address_lng
      OR NEW.rating         IS DISTINCT FROM OLD.rating
      OR NEW.rating_comment IS DISTINCT FROM OLD.rating_comment
      OR NEW.rated_at       IS DISTINCT FROM OLD.rated_at
    THEN
      RAISE EXCEPTION 'Workers may only update status/description on their assigned bookings'
        USING ERRCODE = '42501';
    END IF;

  ELSIF auth.uid() = OLD.customer_id THEN
    IF NEW.worker_id      IS DISTINCT FROM OLD.worker_id
      OR NEW.price         IS DISTINCT FROM OLD.price
      OR NEW.address       IS DISTINCT FROM OLD.address
      OR NEW.address_lat   IS DISTINCT FROM OLD.address_lat
      OR NEW.address_lng   IS DISTINCT FROM OLD.address_lng
      OR NEW.description   IS DISTINCT FROM OLD.description
    THEN
      RAISE EXCEPTION 'Customers may only cancel or rate their own bookings'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status <> 'cancelled' THEN
      RAISE EXCEPTION 'Customers may only cancel, not progress booking status'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

-- validate_booking_status_transition: add the one new backward transition
-- this redesign needs -- accepted -> pending, ONLY for the "worker didn't
-- move within 60 min" auto-reset case below. Everything else unchanged.
CREATE OR REPLACE FUNCTION public.validate_booking_status_transition()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _valid_next text;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF OLD.status IN ('completed', 'cancelled') THEN
    RAISE EXCEPTION 'Booking status "%" is terminal — cannot change to "%"', OLD.status, NEW.status
      USING ERRCODE = '23514';
  END IF;

  IF NEW.status = 'cancelled' THEN
    RETURN NEW;
  END IF;

  IF OLD.status = 'pending' THEN
    IF NEW.status NOT IN ('accepted', 'unmatched') THEN
      RAISE EXCEPTION 'Invalid booking status transition: "%" -> "%" (only "accepted" or "unmatched" allowed next)',
        OLD.status, NEW.status USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.status = 'accepted' AND NEW.status = 'pending' THEN
    -- Worker-abandonment reset: no movement within the configured window.
    -- Only the system cron reaches this (see restrict_booking_update_fields
    -- — auth.uid() IS NULL bypasses that trigger, and this one has no
    -- caller-identity check at all, matching its existing behavior for
    -- every other transition).
    RETURN NEW;
  END IF;

  _valid_next := CASE OLD.status
    WHEN 'accepted'    THEN 'on_the_way'
    WHEN 'on_the_way'  THEN 'arrived'
    WHEN 'arrived'     THEN 'in_progress'
    WHEN 'in_progress' THEN 'completed'
    WHEN 'unmatched'   THEN NULL
    ELSE NULL
  END;

  IF NEW.status IS DISTINCT FROM _valid_next THEN
    RAISE EXCEPTION 'Invalid booking status transition: "%" -> "%" (only "%" is allowed next)',
      OLD.status, NEW.status, COALESCE(_valid_next, 'nothing')
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$function$;

-- The two-stage movement reminder (design doc section 4.2):
--   30 min after accepted_at, no progress (still 'accepted'),
--     movement_reminder_sent = false -> notify worker, set flag true
--   60 min after accepted_at (i.e. 30 min after the reminder), still no
--     progress -> reset worker_id=NULL, status='pending', clear
--     batch_started_at (so the main progression cron picks this booking
--     up on its very next tick and broadcasts a fresh batch), excluding
--     the abandoning worker via booking_offers' existing UNIQUE constraint.
--   Per the design doc: the abandoning worker's booking_offers row stays
--   'accepted' (not relabeled) — that IS the record of what happened, and
--   the UNIQUE(booking_id, worker_id) constraint is what prevents them
--   from being re-offered the same job, not a new status value.
CREATE OR REPLACE FUNCTION public.check_booking_movement_progress()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _url text;
  _secret text;
  r record;
BEGIN
  SELECT setting_value INTO _url FROM platform_settings WHERE setting_key = 'edge_fn_push_url';
  SELECT decrypted_secret INTO _secret FROM vault.decrypted_secrets WHERE name = 'push_webhook_secret';

  -- Stage 1: 30-minute reminder.
  FOR r IN
    SELECT * FROM bookings
    WHERE status = 'accepted' AND movement_reminder_sent = false
      AND accepted_at IS NOT NULL AND accepted_at < now() - interval '30 minutes'
  LOOP
    UPDATE bookings SET movement_reminder_sent = true WHERE id = r.id;
    IF _url IS NOT NULL AND _url <> '' THEN
      PERFORM net.http_post(
        url := _url,
        headers := jsonb_build_object('Content-Type','application/json','x-webhook-secret', _secret),
        body := jsonb_build_object('type','movement_reminder','table','bookings','record', row_to_json(r)::jsonb)
      );
    END IF;
  END LOOP;

  -- Stage 2: 60-minute auto-reset (still accepted, reminder already sent,
  -- 30 more minutes have passed with zero status progress).
  FOR r IN
    SELECT * FROM bookings
    WHERE status = 'accepted' AND movement_reminder_sent = true
      AND accepted_at IS NOT NULL AND accepted_at < now() - interval '60 minutes'
  LOOP
    UPDATE bookings
    SET worker_id = NULL, status = 'pending', accepted_at = NULL,
        movement_reminder_sent = false, batch_started_at = NULL
    WHERE id = r.id;

    IF _url IS NOT NULL AND _url <> '' THEN
      PERFORM net.http_post(
        url := _url,
        headers := jsonb_build_object('Content-Type','application/json','x-webhook-secret', _secret),
        body := jsonb_build_object('type','worker_removed_no_movement','table','bookings','record', row_to_json(r)::jsonb)
      );
    END IF;
  END LOOP;
END;
$function$;

SELECT cron.schedule('check-booking-movement-progress', '*/5 * * * *',
  $$SELECT public.check_booking_movement_progress();$$);
