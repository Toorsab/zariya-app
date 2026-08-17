-- CRITICAL — worker last-known GPS location was readable directly off
-- public.profiles by any authenticated user, for any worker, with no
-- booking relationship required.
--
-- Root cause: 20260723092252_fix_profiles_column_select_grant.sql granted
-- column-level SELECT on last_lat/last_lng (alongside name, city, etc.) to
-- anon and authenticated as part of the general worker-listing whitelist.
-- Column-level GRANT/REVOKE are tracked independently of table-level
-- GRANT/REVOKE in Postgres — so the later table-level
-- `REVOKE SELECT ON public.profiles FROM anon` in
-- 20260723093008_restrict_profiles_select_to_authenticated_only.sql did not
-- necessarily strip these two column-level grants; regardless of that, the
-- grant to `authenticated` (i.e. any logged-in user, which in this app is
-- effectively everyone past onboarding) was never revoked at all. Combined
-- with WorkerHomeScreen.js's toggleAvailability only ever updating
-- is_available (never nulling last_lat/last_lng on going offline — confirmed
-- in that screen), a worker's approximate location sits in the DB
-- indefinitely, joinable to their name/city from the same whitelist — a
-- real physical safety/stalking risk for blue-collar workers, not just a
-- data leak.
--
-- Fix: explicitly revoke SELECT on last_lat/last_lng at the column level
-- from both anon and authenticated (unambiguous regardless of the current
-- effective grant state), and expose worker location only through a
-- row-scoped SECURITY DEFINER RPC — same pattern as get_my_profile() /
-- get_email_by_phone() from 20260720_profile_privilege_and_pii_fix.sql —
-- that returns coordinates only when the calling user (auth.uid()) is the
-- customer on an active, worker-assigned booking with that worker.
-- location_updated_at is included defensively even though it was never in
-- the original grant list, so it can't be added to profiles' column
-- whitelist by a future migration without going through this same RPC.

REVOKE SELECT (last_lat, last_lng, location_updated_at)
  ON public.profiles FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_worker_location(p_worker_id uuid)
RETURNS TABLE(last_lat numeric, last_lng numeric)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.last_lat, p.last_lng
  FROM public.profiles p
  WHERE p.id = p_worker_id
    AND EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.worker_id = p_worker_id
        AND b.customer_id = auth.uid()
        -- Mirrors WORKER_TRACKING_STATUSES in src/lib/bookingStatuses.js —
        -- excludes 'pending' (no worker assigned/trackable yet) and every
        -- terminal status (completed/cancelled/unmatched).
        AND b.status IN ('accepted', 'on_the_way', 'arrived', 'in_progress')
    );
$$;

-- authenticated only — a customer must be logged in to have a booking at
-- all, so anon has no legitimate call pattern here.
GRANT EXECUTE ON FUNCTION public.get_worker_location(uuid) TO authenticated;

-- ============================================================================
-- ACTION NEEDED (code change, included in this same delivery):
-- CustomerHomeScreen.js's pollWorkerLocation currently does
-- `.from('profiles').select('last_lat, last_lng').eq('id', activeBooking.worker_id)`
-- directly — this will now return zero rows once the column grant above
-- applies (permission denied at the column level for last_lat/last_lng).
-- Switched to `.rpc('get_worker_location', { p_worker_id: activeBooking.worker_id })`.
-- ============================================================================
