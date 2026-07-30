-- Fixes the admin panel (zariya-admin-final.html), which broke as a side
-- effect of 20260722100000_fix_profiles_column_select_grant.sql +
-- 20260722100500_restrict_profiles_select_authenticated_only.sql. Those
-- migrations were correct and are NOT being loosened here — the admin
-- panel authenticates as a real `authenticated` Supabase Auth user (same
-- role the column-grant restriction applies to), so its `select('*')`
-- calls and its reads of blocked columns (phone, cnic, cnic_front_url,
-- cnic_back_url, selfie_url, push_token) now fail with permission errors.
--
-- Fix: SECURITY DEFINER RPCs, same pattern as get_my_profile()/
-- get_email_by_phone() — these run with the function owner's privileges
-- (bypassing the column/table grant restriction safely) and self-check
-- that the CALLER is actually an admin before returning anything. This
-- keeps the column-grant restriction intact for every other authenticated
-- user; only a real admin's session can pull full profile rows.
--
-- Admin check reuses the exact dual-mechanism pattern already used by
-- protect_profile_privileged_columns() (role = 'admin' OR is_admin =
-- true) — both are actively used elsewhere in this schema and may not
-- always be in sync, so both are checked here too for consistency.

-- ── admin_list_workers ──────────────────────────────────────────────────
-- Covers: dashboard worker/online counts (select('*').eq('role','worker')),
-- and the worker management table (same filter + order by created_at desc).
CREATE OR REPLACE FUNCTION public.admin_list_workers()
RETURNS SETOF public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND (role = 'admin' OR is_admin = true)
  ) THEN
    RAISE EXCEPTION 'Not authorized: admin access required' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT * FROM public.profiles WHERE role = 'worker' ORDER BY created_at DESC;
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_list_workers() TO authenticated;

-- ── admin_list_customers ────────────────────────────────────────────────
-- Covers: customer management table.
CREATE OR REPLACE FUNCTION public.admin_list_customers()
RETURNS SETOF public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND (role = 'admin' OR is_admin = true)
  ) THEN
    RAISE EXCEPTION 'Not authorized: admin access required' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT * FROM public.profiles WHERE role = 'customer' ORDER BY created_at DESC;
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_list_customers() TO authenticated;

-- ── admin_get_profile_by_id ─────────────────────────────────────────────
-- Covers: worker detail modal (any role, single row by id).
CREATE OR REPLACE FUNCTION public.admin_get_profile_by_id(p_id uuid)
RETURNS SETOF public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND (role = 'admin' OR is_admin = true)
  ) THEN
    RAISE EXCEPTION 'Not authorized: admin access required' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT * FROM public.profiles WHERE id = p_id;
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_get_profile_by_id(uuid) TO authenticated;

-- ── admin_list_verification_queue ───────────────────────────────────────
-- Covers: verification queue table (all workers with a non-null
-- verification_status) AND the dashboard's pending-verification count,
-- which can filter this same result client-side (status='pending' AND
-- is_verified=false) rather than needing a second RPC.
CREATE OR REPLACE FUNCTION public.admin_list_verification_queue()
RETURNS SETOF public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND (role = 'admin' OR is_admin = true)
  ) THEN
    RAISE EXCEPTION 'Not authorized: admin access required' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT * FROM public.profiles
  WHERE role = 'worker' AND verification_status IS NOT NULL
  ORDER BY created_at DESC;
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_list_verification_queue() TO authenticated;

-- ── admin_count_push_recipients ─────────────────────────────────────────
-- Covers: broadcast-notification audience count. p_role NULL = 'all'.
-- NOTE: this doesn't fully replace the original head:true/count:'exact'
-- no-row-fetch optimization (RETURNS integer here still requires the
-- planner to scan matching rows to count them, same as the original
-- query did server-side) — no meaningful behavior change for the
-- admin panel's small user counts at this project's current scale.
CREATE OR REPLACE FUNCTION public.admin_count_push_recipients(p_role text DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _count integer;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND (role = 'admin' OR is_admin = true)
  ) THEN
    RAISE EXCEPTION 'Not authorized: admin access required' USING ERRCODE = '42501';
  END IF;

  SELECT count(*) INTO _count
  FROM public.profiles
  WHERE push_token IS NOT NULL
    AND (p_role IS NULL OR role = p_role);

  RETURN _count;
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_count_push_recipients(text) TO authenticated;

-- None of these are granted to `anon` — the admin panel always logs in as
-- a real Supabase Auth user first; there's no legitimate anon use case.
