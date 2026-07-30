-- last_lat / last_lng were previously added directly via the Supabase
-- Dashboard (never captured in a tracked migration — same pattern that
-- happened with RLS policies earlier in this project). This migration
-- makes them idempotent/tracked, and adds location_updated_at, which
-- was genuinely never created anywhere: WorkerHomeScreen.js writes it
-- on every location update (availability toggle + active-job watch
-- loop), and every one of those writes was silently failing because
-- the column didn't exist. Confirmed live before this fix: 0 of 4
-- worker profiles had last_lat/last_lng populated despite the writes
-- having run.

alter table public.profiles add column if not exists last_lat numeric;
alter table public.profiles add column if not exists last_lng numeric;
alter table public.profiles add column if not exists location_updated_at timestamptz;
