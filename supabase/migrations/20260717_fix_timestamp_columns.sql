-- ============================================================================
-- Zariya — Fix timestamp columns missing timezone info (root cause of job
-- requests appearing to expire instantly, and a likely source of subtly
-- wrong dates elsewhere in the app)
--
-- All these tables were created via the Supabase Dashboard UI rather than a
-- migration file (a known pattern in this project — see handoff doc §9),
-- and the Dashboard's table creator defaults new timestamp columns to
-- `timestamp without time zone` unless explicitly changed to `timestamptz`.
--
-- Concretely, this caused: WorkerHomeScreen's job-request countdown parsed
-- `bookings.created_at` and — because PostgREST returns these columns
-- without a timezone suffix — misinterpreted the timestamp, adding several
-- hours of phantom "elapsed" time and blowing past the expiry threshold
-- (10 minutes) within seconds of a request being created. The same
-- underlying issue likely affects displayed dates elsewhere (booking
-- history timestamps, dispute timestamps, etc.), just less dramatically
-- than an instant-expiry countdown.
--
-- Fix: convert each affected column to `timestamptz`. `AT TIME ZONE 'UTC'`
-- is correct here (not just a guess) because Supabase-hosted Postgres
-- instances run with their session timezone set to UTC by default — so a
-- naive timestamp written via `DEFAULT now()` already holds a UTC wall-clock
-- value, just with the timezone tag stripped by the column type. This
-- re-attaches that same UTC tag rather than shifting the actual values.
-- ============================================================================

ALTER TABLE public.bookings
  ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC',
  ALTER COLUMN rated_at   TYPE timestamptz USING rated_at   AT TIME ZONE 'UTC';

ALTER TABLE public.disputes
  ALTER COLUMN created_at  TYPE timestamptz USING created_at  AT TIME ZONE 'UTC',
  ALTER COLUMN resolved_at TYPE timestamptz USING resolved_at AT TIME ZONE 'UTC';

ALTER TABLE public.platform_settings
  ALTER COLUMN updated_at TYPE timestamptz USING updated_at AT TIME ZONE 'UTC';

ALTER TABLE public.profiles
  ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC';

ALTER TABLE public.services
  ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC';

ALTER TABLE public.sub_services
  ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC';

-- NOTE: this migration is NOT safely re-runnable as-is (ALTER COLUMN TYPE on
-- an already-timestamptz column will simply no-op without error, so running
-- it twice is harmless — Postgres allows converting timestamptz to
-- timestamptz trivially). Safe to run once now; safe to re-run later too.
