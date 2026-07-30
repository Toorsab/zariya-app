-- Scheduled/future bookings (scheduled_date + scheduled_time_slot, set at
-- booking creation in BookingScreen.js) were being written to the DB but
-- nothing ever read them back on the worker side — WorkerHomeScreen.js
-- treated every accepted booking identically, jumping straight into the
-- live on_the_way/arrived/in_progress flow regardless of whether the job
-- was scheduled for right now or three days from now. This adds the
-- server-side half of the fix: a reminder notification fired when a
-- scheduled booking's time is approaching, so the worker knows to start
-- the live flow. The client-side half (hiding live-flow buttons on
-- scheduled bookings until their time is near) is a separate JS change,
-- not this migration.

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS scheduled_reminder_sent boolean DEFAULT false;

-- Maps a time-slot key (as used by BookingScreen.js's TIME_SLOTS) to its
-- start time, so scheduled_date + scheduled_time_slot can be compared
-- against now(). Kept as a small SQL function rather than duplicating this
-- mapping inline everywhere it's needed.
CREATE OR REPLACE FUNCTION public.slot_start_time(slot text)
RETURNS time
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE slot
    WHEN 'morning'   THEN time '08:00'
    WHEN 'afternoon' THEN time '12:00'
    WHEN 'evening'   THEN time '17:00'
    ELSE time '08:00'
  END;
$$;

CREATE OR REPLACE FUNCTION public.send_scheduled_booking_reminders()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _url    text;
  _secret text;
  r       record;
BEGIN
  SELECT setting_value INTO _url
  FROM public.platform_settings
  WHERE setting_key = 'edge_fn_push_url';

  IF _url IS NULL OR _url = '' THEN
    RETURN;
  END IF;

  SELECT decrypted_secret INTO _secret
  FROM vault.decrypted_secrets
  WHERE name = 'push_webhook_secret';

  -- Reminder window: fire once when the scheduled start time is between
  -- now and 2 hours from now. The lower bound (now - 30 min) guards
  -- against a booking that was already past-due when this job last ran
  -- (e.g. the cron was paused) still getting a (late but useful) reminder,
  -- without re-notifying for bookings that are long past.
  FOR r IN
    SELECT * FROM public.bookings
    WHERE status = 'accepted'
      AND scheduled_date IS NOT NULL
      AND scheduled_reminder_sent = false
      AND (scheduled_date + slot_start_time(scheduled_time_slot))
            BETWEEN (now() - interval '30 minutes') AND (now() + interval '2 hours')
  LOOP
    PERFORM net.http_post(
      url     := _url,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-webhook-secret', _secret
      ),
      body := jsonb_build_object(
        'type',   'scheduled_reminder',
        'table',  'bookings',
        'record', row_to_json(r)::jsonb
      )
    );

    UPDATE public.bookings SET scheduled_reminder_sent = true WHERE id = r.id;
  END LOOP;
END;
$$;

DO $$
BEGIN
  PERFORM cron.unschedule('send-scheduled-booking-reminders');
EXCEPTION WHEN OTHERS THEN
  NULL; -- didn't exist yet, nothing to remove
END $$;

SELECT cron.schedule(
  'send-scheduled-booking-reminders',
  '*/15 * * * *', -- every 15 minutes
  $$SELECT public.send_scheduled_booking_reminders();$$
);

-- Verify it's scheduled:
--   SELECT jobid, jobname, schedule, active FROM cron.job WHERE jobname = 'send-scheduled-booking-reminders';
-- Check recent run history:
--   SELECT * FROM cron.job_run_details ORDER BY start_time DESC LIMIT 10;
