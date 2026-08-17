-- Phase 4.4: closes the gap where the same CNIC could be used to register
-- multiple worker accounts. Partial unique index (not a table-level
-- constraint) since customers don't have a cnic value and NULLs shouldn't
-- collide with each other.
-- Verified no existing duplicates before applying (0 rows returned from
-- a GROUP BY cnic HAVING count(*) > 1 check on live data).
CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_unique_worker_cnic
  ON public.profiles (cnic)
  WHERE role = 'worker' AND cnic IS NOT NULL;
