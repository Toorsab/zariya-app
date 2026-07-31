-- Extend the existing status state machine (unchanged for every status
-- that already existed) to add 'unmatched':
--   pending -> unmatched   (batch cron gives up: no candidates left)
--   unmatched -> cancelled (customer can still cancel; same rule as every
--                           other non-terminal state)
-- No other transition out of 'unmatched' is defined (customer must create
-- a fresh booking to try again) — this is a deliberate MVP choice, not an
-- oversight: no product spec was given for an "un-unmatch"/manual-admin-
-- reassign recovery path, so I'm not inventing one silently. Flagging this
-- explicitly rather than guessing at a recovery flow.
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

-- Extend the update-field-restriction trigger:
--  1. New explicit branch for a worker accepting a batch offer (OLD.worker_id
--     IS NULL -> NEW.worker_id = them, status pending->accepted, nothing
--     else changed). Gated on a transaction-local flag that ONLY
--     accept_booking_offer() sets, same pattern as recompute_worker_stats'
--     app.trusted_stats_update flag.
--  2. SECURITY FIX (found during this redesign, not previously known):
--     when OLD.worker_id IS NULL and the caller is neither branch below
--     (not yet a worker on this booking, not the customer), the ORIGINAL
--     trigger fell through and returned NEW completely unrestricted —
--     RLS's bookings_update policy (worker_id=auth.uid() OR
--     customer_id=auth.uid()) already blocks this for ordinary callers
--     today since worker_id is null and they aren't the customer, so it
--     wasn't reachable via RLS-gated paths — but this trigger is also
--     reached via SECURITY DEFINER functions that bypass RLS (like the
--     new accept_booking_offer() RPC), so leaving that fallthrough silent
--     would have meant "any future SECURITY DEFINER function touching
--     bookings" inherits an unrestricted write by accident. Closed
--     explicitly now rather than relying on it never being hit.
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
    -- else: caller is the customer, falls through to the customer branch below as before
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
