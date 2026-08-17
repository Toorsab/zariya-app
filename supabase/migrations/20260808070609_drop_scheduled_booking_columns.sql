-- ============================================================================
-- Zariya — Drop scheduled/future-booking columns (full cleanup)
--
-- Follow-up to 20260808070313_remove_scheduled_booking_feature.sql, which
-- tore down the cron/functions/index but deliberately kept the columns to
-- preserve 26 historical rows. Per explicit product decision, doing a full
-- clean removal now — historical scheduled_date/scheduled_time_slot values
-- on old completed/cancelled bookings are being discarded, not migrated
-- anywhere. This is intentionally destructive and irreversible.
-- ============================================================================

ALTER TABLE public.bookings
  DROP COLUMN IF EXISTS scheduled_date,
  DROP COLUMN IF EXISTS scheduled_time_slot,
  DROP COLUMN IF EXISTS scheduled_reminder_sent;
