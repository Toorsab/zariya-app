-- ============================================================================
-- Zariya — Server-side booking expiry backstop (verified-bugs pass, external
-- review item: "Pending requests expire only in the worker app")
--
-- WorkerHomeScreen.js already expires stale 'pending' bookings client-side
-- for a responsive UI (see computeRemaining/expireBooking) — that stays as
-- is, it gives instant feedback when the worker has the app open. This adds
-- a server-side backstop via pg_cron that runs every minute and does the
-- same expiry check independently, so a booking still gets expired even if
-- the worker never opens the Requests screen, force-closes the app, or has
-- no connection. Both can run without conflict — the client's
-- `.eq('status', 'pending')` guard (already in place) means whichever one
-- gets there first simply makes the other a no-op.
--
-- Matches the client's exact behavior: only sets status = 'cancelled',
-- nothing else (same fields left untouched as the client-side version).
-- ============================================================================

-- pg_cron may already be enabled on this project (Supabase enables it by
-- default on most plans) — safe to run even if so.
CREATE EXTENSION IF NOT EXISTS pg_cron;

CREATE OR REPLACE FUNCTION public.expire_stale_pending_bookings()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _expiry_mins numeric;
BEGIN
  SELECT COALESCE(NULLIF(setting_value, '')::numeric, 3)
    INTO _expiry_mins
  FROM public.platform_settings
  WHERE setting_key = 'job_request_expiry_mins';

  IF _expiry_mins IS NULL THEN
    _expiry_mins := 3;
  END IF;

  UPDATE public.bookings
  SET status = 'cancelled'
  WHERE status = 'pending'
    AND created_at < (now() - (_expiry_mins || ' minutes')::interval);
END;
$$;

-- Remove any previous schedule with this name before re-creating, so this
-- migration is safe to re-run without ending up with duplicate cron jobs.
DO $$
BEGIN
  PERFORM cron.unschedule('expire-stale-pending-bookings');
EXCEPTION WHEN OTHERS THEN
  NULL; -- didn't exist yet, nothing to remove
END $$;

SELECT cron.schedule(
  'expire-stale-pending-bookings',
  '* * * * *', -- every minute
  $$SELECT public.expire_stale_pending_bookings();$$
);

-- Verify it's scheduled:
--   SELECT jobid, jobname, schedule, active FROM cron.job WHERE jobname = 'expire-stale-pending-bookings';
-- Check recent run history (useful if bookings still aren't expiring):
--   SELECT * FROM cron.job_run_details ORDER BY start_time DESC LIMIT 10;
