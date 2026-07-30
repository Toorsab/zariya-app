-- Root cause: table-level `GRANT SELECT ON profiles TO anon, authenticated`
-- was overriding the column-level REVOKE from
-- 20260720_profile_privilege_and_pii_fix.sql. In Postgres, a table-level
-- SELECT grant covers all columns regardless of column-level REVOKEs —
-- column-level REVOKE only removes column-level grants, it cannot carve
-- an exception out of a broader table-level grant. This is why
-- phone/email/cnic/is_admin/push_token/etc. were still readable by anon
-- and authenticated despite the earlier migration's REVOKE — confirmed
-- live: any unauthenticated request could dump the entire profiles table
-- including phone, email, cnic, is_admin, push_token for every user.
--
-- Fix: revoke table-level SELECT entirely, then grant SELECT only on the
-- columns the app actually needs — verified against every direct
-- `.from('profiles').select(...)` call in the codebase (src/utils/workers.js,
-- WorkerPublicProfileScreen.js, WorkerSelectionScreen.js, WorkerProfileScreen.js,
-- CustomerHomeScreen.js, AuthContext.js), including columns referenced only
-- in .eq()/filter clauses (Postgres requires SELECT privilege on filtered
-- columns too, not just output columns — e.g. `role` is filtered but never
-- appears in a select() list). Sensitive columns remain reachable only via
-- get_my_profile() / get_email_by_phone(), both SECURITY DEFINER, which
-- bypass table/column grants safely (self-scoped by auth.uid() / exact
-- phone match).
--
-- Verified after applying: (1) `SET ROLE anon; SELECT phone FROM profiles`
-- correctly throws `permission denied for table profiles`. (2) Every real
-- query pattern used by the app (worker listing/filtering, own-profile
-- detail, public worker profile, id+role lookup) re-run as anon/
-- authenticated and returns data with no error.

REVOKE SELECT ON public.profiles FROM anon, authenticated;

GRANT SELECT (
  id, name, role, service_type, is_available, is_verified, avg_rating,
  city, last_lat, last_lng, created_at, bio, skills, courses,
  working_hours, profile_photo_url, experience
) ON public.profiles TO anon, authenticated;
