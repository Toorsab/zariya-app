-- The scheduled-booking-reminder cron (send_scheduled_booking_reminders,
-- runs every 15 min via pg_cron) queries:
--   WHERE status='accepted' AND scheduled_date IS NOT NULL
--     AND scheduled_reminder_sent=false AND (scheduled_date + slot_start_time(...)) BETWEEN ...
-- Currently this only has bookings_status_idx to lean on, which at scale
-- would mean scanning every 'accepted' booking (the vast majority of which
-- are immediate "Abhi Chahiye" jobs, not scheduled ones) just to filter
-- down to the small scheduled subset every 15 minutes. A partial index
-- targeting exactly this cron's filter shape lets it find candidates
-- directly instead of scanning-then-filtering.

CREATE INDEX IF NOT EXISTS bookings_scheduled_reminder_pending_idx
  ON public.bookings (scheduled_date)
  WHERE status = 'accepted' AND scheduled_reminder_sent = false AND scheduled_date IS NOT NULL;
