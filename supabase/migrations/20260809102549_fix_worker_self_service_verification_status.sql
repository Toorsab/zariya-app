-- BUG FIX: protect_profile_privileged_columns() was blocking the legitimate
-- self-service transition a worker makes when submitting/resubmitting
-- verification (VerificationScreen.js: UPDATE profiles SET
-- verification_status = 'pending' WHERE id = auth.uid()).
--
-- The trigger unconditionally reset NEW.verification_status := OLD.verification_status
-- for any non-admin UPDATE, treating it as a privileged column across the
-- board. That's correct for blocking self-assignment of 'approved' (real
-- privilege escalation), but it also silently discarded the worker's own
-- 'pending' submission, so verification_status never actually left
-- 'not_started'/'rejected' in the DB. Two visible symptoms, one root cause:
--   1. Admin panel verification queue / sidebar badge never showed new
--      submissions (they never reached 'pending' in the DB).
--   2. Workers who submitted verification would see the correct "pending"
--      screen only within that same app session (from local React state),
--      but on next app open the DB still showed 'not_started'/'rejected',
--      so the app prompted them to apply again.
--
-- Fix: allow the single narrow transition NEW.verification_status = 'pending'
-- when OLD.verification_status IN ('not_started','rejected'). This is not a
-- privilege escalation — it only queues the worker for admin review, it does
-- not grant is_verified or anything else. Every other value (including
-- self-assigning 'approved', or moving away from 'pending' once admin is
-- reviewing) remains fully locked to OLD, exactly as before.

CREATE OR REPLACE FUNCTION public.protect_profile_privileged_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _is_admin boolean;
  _trusted_stats_update boolean := coalesce(current_setting('app.trusted_stats_update', true), 'off') = 'on';
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND (role = 'admin' OR is_admin = true)
  ) INTO _is_admin;

  IF _is_admin THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    NEW.role                := OLD.role;
    NEW.is_verified          := OLD.is_verified;

    -- NARROW FIX: allow a worker to self-submit for review.
    IF NEW.verification_status = 'pending'
       AND OLD.verification_status IN ('not_started', 'rejected') THEN
      NEW.verification_status := 'pending'; -- explicit, allowed
    ELSE
      NEW.verification_status := OLD.verification_status;
    END IF;

    NEW.is_suspended         := OLD.is_suspended;
    NEW.is_admin             := OLD.is_admin;
    IF NOT _trusted_stats_update THEN
      NEW.avg_rating            := OLD.avg_rating;
      NEW.active_booking_count  := OLD.active_booking_count;
    END IF;
  ELSE
    IF NEW.role = 'admin' THEN
      NEW.role := 'customer';
    END IF;
    NEW.is_verified          := false;
    NEW.verification_status  := 'not_started';
    NEW.is_suspended         := false;
    NEW.avg_rating            := NULL;
    NEW.active_booking_count  := 0;
    NEW.is_admin             := false;
  END IF;

  RETURN NEW;
END;
$$;
