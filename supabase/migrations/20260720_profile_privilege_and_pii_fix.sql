-- ============================================================================
-- Zariya — CRITICAL fixes from live RLS audit (Phase 3 of the verified-bugs
-- pass — these were flagged as unable to verify from code alone since
-- profiles/bookings/etc RLS was set up via Dashboard, not migrations. Now
-- verified against the actual live policies and confirmed exploitable.)
--
-- FINDING 1 (CRITICAL — privilege escalation): profiles_update and
-- profiles_update_own both allow any user to update their own row with NO
-- column restriction. RLS controls which ROWS are affected, not which
-- COLUMNS — meaning any authenticated user could run
-- `UPDATE profiles SET role='admin', is_verified=true WHERE id = auth.uid()`
-- through the normal REST API and it would succeed. profiles_insert
-- (with_check: true) allows the same at signup time.
--
-- FINDING 2 (CRITICAL — PII exposure): profiles_select / profiles_select_all
-- both have `qual = true` — every row, every column, to anyone with a valid
-- session. The app itself never selects phone/CNIC/email columns for other
-- users (verified earlier this session) — but that's app-code discipline,
-- not a database guarantee. A direct REST API call bypassing the app
-- entirely could harvest every user's phone, CNIC, and email.
-- ============================================================================


-- ── FIX 1: Block self-privilege-escalation (silent, not error-based) ───────
-- Silently resets privileged columns back to their existing/safe value
-- rather than raising an exception — so a normal profile edit (bio, skills,
-- working_hours, etc.) that happens to also carry these fields unchanged is
-- completely unaffected, and even a malicious attempt doesn't hard-fail the
-- whole request, it just quietly doesn't take effect on these fields.
-- Covers both UPDATE (existing accounts) and INSERT (signup) paths.
CREATE OR REPLACE FUNCTION public.protect_profile_privileged_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _is_admin boolean;
BEGIN
  -- System/service-role calls (admin panel, backend automation) have no
  -- end-user JWT context — auth.uid() is NULL — let those through
  -- unrestricted, same escape hatch used elsewhere this session.
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  -- Checks BOTH admin mechanisms found in this schema's existing policies
  -- (role = 'admin' and is_admin = true) — safest option given both are
  -- actively used elsewhere and may not always be in sync.
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND (role = 'admin' OR is_admin = true)
  ) INTO _is_admin;

  IF _is_admin THEN
    RETURN NEW; -- admins may set these via the normal admin panel flow
  END IF;

  IF TG_OP = 'UPDATE' THEN
    NEW.role                := OLD.role;
    NEW.is_verified          := OLD.is_verified;
    NEW.verification_status  := OLD.verification_status;
    NEW.is_suspended         := OLD.is_suspended;
    NEW.avg_rating           := OLD.avg_rating;
    NEW.is_admin             := OLD.is_admin;
  ELSE
    -- INSERT (signup): no OLD row to fall back to — force safe starting
    -- values. Still allows the signup flow's own role choice
    -- (customer/worker) through, only blocks self-assigning 'admin'.
    IF NEW.role = 'admin' THEN
      NEW.role := 'customer';
    END IF;
    NEW.is_verified          := false;
    NEW.verification_status  := 'pending';
    NEW.is_suspended         := false;
    NEW.avg_rating           := NULL;
    NEW.is_admin             := false;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_privileged_columns ON public.profiles;
CREATE TRIGGER trg_protect_profile_privileged_columns
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_privileged_columns();

-- Defense in depth — clean up the overly-permissive/duplicate policies too
-- (the trigger above is the real protection either way):
DROP POLICY IF EXISTS profiles_insert ON public.profiles; -- was with_check:true, fully open
DROP POLICY IF EXISTS profiles_update ON public.profiles; -- duplicate of profiles_update_own


-- ── FIX 2: Column-level protection for the most sensitive fields ───────────
-- Row policies stay broad (still needed so people can browse worker
-- profiles, see the other party's name on a booking, etc.) — this adds a
-- column-level restriction underneath, which Postgres enforces
-- independently of RLS. These columns become unreadable via direct table
-- SELECT for authenticated/anon, regardless of which row-level policy
-- would otherwise allow the row.
REVOKE SELECT (
  phone, email, cnic, cnic_front_url, cnic_back_url, selfie_url,
  push_token, is_admin, is_suspended, auto_assign_enabled, show_phone, auth_provider
) ON public.profiles FROM authenticated, anon;

-- Column-level REVOKE isn't row-aware — it blocks direct SELECT on these
-- columns for EVERYONE, including a user reading their OWN data (needed by
-- AuthContext.js's fetchProfile, called at every login/session-restore).
-- This RPC returns the full row, but only ever for auth.uid()'s own id —
-- SECURITY DEFINER lets it read the column-restricted fields internally,
-- safely, since it can never return anyone else's row.
CREATE OR REPLACE FUNCTION public.get_my_profile()
RETURNS SETOF public.profiles
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT * FROM public.profiles WHERE id = auth.uid();
$$;

GRANT EXECUTE ON FUNCTION public.get_my_profile() TO authenticated;

-- The phone-login flow (AuthContext.js: signInWithPhone) used to filter
-- profiles directly by phone to find the matching email — which needs
-- SELECT on both `phone` and `email`, conflicting with the REVOKE above.
-- Replaced with a SECURITY DEFINER RPC that does the lookup server-side
-- instead, so the client never needs column-level SELECT access on either
-- column at all. Returns only the email needed to proceed with login.
CREATE OR REPLACE FUNCTION public.get_email_by_phone(p_phone text)
RETURNS TABLE(email text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT p.email FROM public.profiles p WHERE p.phone = p_phone;
END;
$$;

-- Callable by anyone, including pre-login (auth.uid() doesn't exist yet at
-- this point in the flow) — same trust boundary the direct table query had
-- before, just without requiring broad column-level SELECT on phone/email
-- for every authenticated user. NOTE: this alone does not fix the
-- account-enumeration concern also raised in the same review (a caller can
-- still tell "phone exists" from "phone doesn't exist" by whether a row
-- comes back) — that needs a deliberate redesign (e.g. always returning a
-- generic response and doing the distinguishing check server-side only),
-- flagged as a separate follow-up, not solved by this migration.
GRANT EXECUTE ON FUNCTION public.get_email_by_phone(text) TO anon, authenticated;

-- ============================================================================
-- ACTION NEEDED (code change, not SQL): AuthContext.js's signInWithPhone
-- currently does `.from('profiles').select('email').eq('phone', trimmed)`
-- directly — this will now fail with a permission error, since `phone` and
-- `email` are both column-revoked above. It needs to call the new RPC
-- instead: `.rpc('get_email_by_phone', { p_phone: trimmed })`. This code
-- change is included separately in this same delivery — see AuthContext.js.
-- ============================================================================
