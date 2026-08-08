-- ============================================================================
-- Zariya — Remove scheduled/future-booking feature (backend half)
--
-- Product decision: customers can no longer pick a future date/time slot
-- when booking; every booking is now effectively "Abhi Chahiye" (now).
-- This tears down the server-side infra that supported the removed
-- DateTimeStep flow:
--   - the 15-min pg_cron job that sent "your scheduled job is coming up"
--     reminders
--   - the two SQL functions it depended on
--   - the partial index built specifically for that cron's query shape
--
-- NOT dropped: bookings.scheduled_date, scheduled_time_slot,
-- scheduled_reminder_sent columns. Checked production first — 26 existing
-- rows have scheduled_date set, all status='completed' or 'cancelled' (none
-- pending/accepted, so nothing was silently orphaned by removing the
-- reminder cron). Dropping the columns would destroy that historical
-- record for zero benefit; the app simply stops writing to them going
-- forward (BookingScreen.tsx no longer sends these fields on insert).
-- ============================================================================

DO $$
BEGIN
  PERFORM cron.unschedule('send-scheduled-booking-reminders');
EXCEPTION WHEN OTHERS THEN
  NULL; -- already gone, nothing to do
END $$;

DROP FUNCTION IF EXISTS public.send_scheduled_booking_reminders();
DROP FUNCTION IF EXISTS public.slot_start_time(text);
DROP INDEX IF EXISTS public.bookings_scheduled_reminder_pending_idx;
