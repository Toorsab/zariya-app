-- P2: now that city_id is an actual hard filter in both matching queries
-- (C1 fix), the existing profiles_worker_matching_idx (role, service_type,
-- is_available, is_verified) doesn't cover it — every city-scoped query
-- would scan the full matching-worker set before filtering by city_id
-- in-memory. Drop and recreate with city_id included.
DROP INDEX IF EXISTS public.profiles_worker_matching_idx;
CREATE INDEX profiles_worker_matching_idx
  ON public.profiles (role, service_type, is_available, is_verified, city_id);
