-- Batch progression — same cron pattern as send_scheduled_booking_reminders
-- (pulls edge_fn_push_url + push_webhook_secret from Vault, same net.http_post
-- call shape). Handles BOTH:
--   (a) a brand-new pending booking that has never been offered yet
--       (batch_started_at IS NULL) -> creates its first batch
--   (b) an existing batch that's exhausted (window elapsed, OR every
--       worker in the current batch has already responded so there's no
--       reason to make everyone wait out the full window) -> progresses
--       to the next batch, excluding every worker ever offered for this
--       booking (booking_offers' UNIQUE(booking_id, worker_id) also
--       backstops this at the DB level regardless of this query's WHERE)
-- One unified loop rather than two separate code paths, since the "what
-- do we do for this booking" logic (rank candidates, insert offers,
-- notify) is identical either way — only the "was there a previous batch
-- to expire first" step differs, and that's a no-op UPDATE (0 rows) when
-- there wasn't one.
--
-- KNOWN SIMPLIFICATION vs. the app's selectBestWorker(): ranks by
-- avg_rating DESC, active_booking_count ASC only (no live Haversine
-- distance calc in SQL) with hard filters on service_id/city_id/
-- is_available/is_verified. Precise distance ranking inside a cron
-- function is a real follow-up worth doing with PostGIS/earth_distance,
-- not attempted here to avoid shipping untested geo-math straight to a
-- live production trigger.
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
    -- Expire anything still pending from the current batch (no-op if this
    -- is the booking's very first batch — nothing to expire yet).
    UPDATE booking_offers SET status = 'expired', responded_at = now()
    WHERE booking_id = _booking.id AND batch_number = _booking.current_batch_number AND status = 'pending';

    SELECT array_agg(worker_id) INTO _already_offered
    FROM booking_offers WHERE booking_id = _booking.id;

    SELECT city_id INTO _customer_city_id FROM profiles WHERE id = _booking.customer_id;

    SELECT array_agg(id) INTO _next_workers FROM (
      SELECT p.id FROM profiles p
      WHERE p.role = 'worker' AND p.is_available = true AND p.is_verified = true
        AND p.service_id IS NOT NULL AND p.service_id = _booking.service_id
        AND (_customer_city_id IS NULL OR p.city_id IS NULL OR p.city_id = _customer_city_id)
        AND (_already_offered IS NULL OR p.id <> ALL(_already_offered))
      ORDER BY p.avg_rating DESC NULLS LAST, p.active_booking_count ASC NULLS LAST
      LIMIT _batch_size
    ) t;

    IF _next_workers IS NULL OR array_length(_next_workers, 1) IS NULL THEN
      -- No candidates left anywhere (or none to begin with) -- terminal state.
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

    -- current_batch_number starts at its existing value (1 for a brand new
    -- booking on its first batch); only increment when this is genuinely a
    -- progression from a previous batch (batch_started_at was already set).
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

SELECT cron.schedule('progress-booking-offer-batches', '* * * * *',
  $$SELECT public.progress_booking_offer_batches();$$);
