-- ============================================================================
-- Zariya — Fix: cross-city leak in auto-assign batch worker selection
--
-- Root cause: progress_booking_offer_batches() (last defined in
-- 20260729191346_worker_matching_redesign_p6_preferred_worker.sql) filters
-- candidate workers with:
--
--   AND (_customer_city_id IS NULL OR p.city_id IS NULL OR p.city_id = _customer_city_id)
--
-- The `p.city_id IS NULL` clause means any worker who hasn't had their own
-- city_id backfilled yet is treated as matching EVERY city — so a Lahore
-- customer can still be auto-matched to a Karachi-based worker whose
-- profile simply hasn't had city_id set. This is exactly the cross-city
-- bug that "C1 fix" (see WorkerSelectionScreen.js / selectBestWorker())
-- was meant to close — it just never made it into the live auto-assign
-- cron path, which uses a hard `.eq('city_id', ...)`-equivalent everywhere
-- else in the app.
--
-- Fix: drop the `p.city_id IS NULL` escape hatch. A worker with no city_id
-- set simply isn't eligible for city-scoped auto-matching until their
-- profile has one — same fail-closed behavior the rest of the app already
-- uses, instead of fail-open.
-- (`_customer_city_id IS NULL` is untouched — that's the legitimate case
-- where the *customer* has no city yet, and city filtering is skipped
-- platform-wide for them, matching WorkerSelectionScreen.js's documented
-- behavior.)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.progress_booking_offer_batches()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _wait_minutes numeric;
  _batch_size   integer;
  _url          text;
  _secret       text;
  _booking      record;
  _already_offered uuid[];
  _next_workers    uuid[];
  _customer_city_id uuid;
BEGIN
  SELECT COALESCE(NULLIF(setting_value,'')::numeric, 2) INTO _wait_minutes
  FROM platform_settings WHERE setting_key = 'worker_offer_batch_wait_minutes';
  _wait_minutes := COALESCE(_wait_minutes, 2);

  SELECT COALESCE(NULLIF(setting_value,'')::integer, 4) INTO _batch_size
  FROM platform_settings WHERE setting_key = 'worker_offer_batch_size';
  _batch_size := COALESCE(_batch_size, 4);

  SELECT setting_value INTO _url FROM platform_settings WHERE setting_key = 'edge_fn_push_url';
  SELECT decrypted_secret INTO _secret FROM vault.decrypted_secrets WHERE name = 'push_webhook_secret';

  FOR _booking IN
    SELECT b.* FROM bookings b
    WHERE b.status = 'pending' AND b.worker_id IS NULL
      AND (
        b.batch_started_at IS NULL
        OR b.batch_started_at + (_wait_minutes || ' minutes')::interval < now()
        OR NOT EXISTS (
          SELECT 1 FROM booking_offers bo
          WHERE bo.booking_id = b.id AND bo.batch_number = b.current_batch_number AND bo.status = 'pending'
        )
      )
    FOR UPDATE OF b SKIP LOCKED
  LOOP
    UPDATE booking_offers SET status = 'expired', responded_at = now()
    WHERE booking_id = _booking.id AND batch_number = _booking.current_batch_number AND status = 'pending';

    SELECT array_agg(worker_id) INTO _already_offered
    FROM booking_offers WHERE booking_id = _booking.id;

    -- The very first batch for a booking with a customer-preferred worker
    -- (manual selection) is that ONE worker alone, not the ranked list —
    -- their explicit choice gets first shot before anyone else is asked.
    IF _booking.batch_started_at IS NULL
       AND _booking.preferred_worker_id IS NOT NULL
       AND (_already_offered IS NULL OR _booking.preferred_worker_id <> ALL(_already_offered))
    THEN
      _next_workers := ARRAY[_booking.preferred_worker_id];
    ELSE
      SELECT city_id INTO _customer_city_id FROM profiles WHERE id = _booking.customer_id;

      -- BUG FIX: removed the `p.city_id IS NULL` escape hatch — see
      -- migration header. A worker with no city_id set is no longer
      -- treated as matching every city.
      SELECT array_agg(id) INTO _next_workers FROM (
        SELECT p.id FROM profiles p
        WHERE p.role = 'worker' AND p.is_available = true AND p.is_verified = true
          AND p.service_id IS NOT NULL AND p.service_id = _booking.service_id
          AND (_customer_city_id IS NULL OR p.city_id = _customer_city_id)
          AND (_already_offered IS NULL OR p.id <> ALL(_already_offered))
        ORDER BY p.avg_rating DESC NULLS LAST, p.active_booking_count ASC NULLS LAST
        LIMIT _batch_size
      ) t;
    END IF;

    IF _next_workers IS NULL OR array_length(_next_workers, 1) IS NULL THEN
      UPDATE bookings SET status = 'unmatched' WHERE id = _booking.id;

      IF _url IS NOT NULL AND _url <> '' THEN
        PERFORM net.http_post(
          url := _url,
          headers := jsonb_build_object('Content-Type','application/json','x-webhook-secret', _secret),
          body := jsonb_build_object(
            'type','UPDATE','table','bookings',
            'record', (SELECT row_to_json(b2)::jsonb FROM bookings b2 WHERE b2.id = _booking.id),
            'old_record', row_to_json(_booking)::jsonb
          )
        );
      END IF;
      CONTINUE;
    END IF;

    UPDATE bookings
    SET current_batch_number = CASE WHEN _booking.batch_started_at IS NULL
                                     THEN _booking.current_batch_number
                                     ELSE _booking.current_batch_number + 1 END,
        batch_started_at = now()
    WHERE id = _booking.id
    RETURNING current_batch_number INTO _booking.current_batch_number;

    INSERT INTO booking_offers (booking_id, worker_id, batch_number, status)
    SELECT _booking.id, w, _booking.current_batch_number, 'pending'
    FROM unnest(_next_workers) AS w;

    IF _url IS NOT NULL AND _url <> '' THEN
      PERFORM net.http_post(
        url := _url,
        headers := jsonb_build_object('Content-Type','application/json','x-webhook-secret', _secret),
        body := jsonb_build_object(
          'type','booking_offer','table','booking_offers',
          'record', jsonb_build_object('booking_id', _booking.id, 'worker_ids', to_jsonb(_next_workers))
        )
      );
    END IF;
  END LOOP;
END;
$function$;
