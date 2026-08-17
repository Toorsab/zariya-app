-- P1: profiles.avg_rating / active_booking_count exist but were never
-- actually maintained (only ever protected from client tampering, or in
-- active_booking_count's case, not even protected). selectBestWorker()
-- was compensating by fetching ALL bookings for every candidate worker on
-- every match and recomputing live — this wires up the columns so that
-- recomputation can be deleted from app code.

-- Step 1: protect_profile_privileged_columns() currently protects
-- avg_rating from client tampering but NOT active_booking_count (real gap
-- — closing it here) and has no way to let a trusted internal process
-- (the new stats trigger below) write real values, since it fires within
-- the same session as whatever normal user's booking change triggered it.
-- Fix: add active_booking_count to the protected list, and add a
-- narrow, transaction-local bypass (a GUC no client can set themselves —
-- not exposed via any RPC or the REST API) used only by
-- recompute_worker_stats() below.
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
    NEW.verification_status  := OLD.verification_status;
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
    NEW.verification_status  := 'pending';
    NEW.is_suspended         := false;
    NEW.avg_rating            := NULL;
    NEW.active_booking_count  := 0;
    NEW.is_admin             := false;
  END IF;

  RETURN NEW;
END;
$$;

-- Step 2: the function that actually computes real values for one worker,
-- matching selectBestWorker()'s exact current semantics so the read-path
-- switch (app code change, separate from this migration) is behavior-
-- identical: avg of bookings.rating where rating IS NOT NULL (defaults to
-- 0, not null, when there are none — same as the JS `: 0` fallback), and
-- count of bookings whose status is one of the "active" statuses.
CREATE OR REPLACE FUNCTION public.recompute_worker_stats(p_worker_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _avg_rating numeric;
  _active_count integer;
BEGIN
  IF p_worker_id IS NULL THEN
    RETURN;
  END IF;

  SELECT AVG(rating) INTO _avg_rating
  FROM public.bookings
  WHERE worker_id = p_worker_id AND rating IS NOT NULL;

  SELECT COUNT(*) INTO _active_count
  FROM public.bookings
  WHERE worker_id = p_worker_id
    AND status IN ('pending','accepted','on_the_way','arrived','in_progress');

  PERFORM set_config('app.trusted_stats_update', 'on', true); -- true = transaction-local only
  UPDATE public.profiles
  SET avg_rating = COALESCE(_avg_rating, 0),
      active_booking_count = COALESCE(_active_count, 0)
  WHERE id = p_worker_id;
  PERFORM set_config('app.trusted_stats_update', 'off', true);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.recompute_worker_stats(uuid) FROM PUBLIC, anon, authenticated;

-- Step 3: trigger to keep it live going forward — fires whenever a
-- booking's status, rating, or worker_id changes (covers assignment,
-- every status transition, and rating submission).
CREATE OR REPLACE FUNCTION public.trg_recompute_worker_stats_fn()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.recompute_worker_stats(NEW.worker_id);
  ELSIF TG_OP = 'UPDATE' THEN
    PERFORM public.recompute_worker_stats(NEW.worker_id);
    IF NEW.worker_id IS DISTINCT FROM OLD.worker_id THEN
      PERFORM public.recompute_worker_stats(OLD.worker_id);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.trg_recompute_worker_stats_fn() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_recompute_worker_stats ON public.bookings;
CREATE TRIGGER trg_recompute_worker_stats
  AFTER INSERT OR UPDATE OF status, rating, worker_id ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_recompute_worker_stats_fn();

-- Step 4: one-time backfill so existing workers have real numbers from
-- the moment the app switches its read path, not just from the next
-- booking event onward. Runs with no JWT context (migration connection),
-- so it bypasses the trigger's client-protection branch entirely — no
-- GUC needed here.
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN SELECT id FROM public.profiles WHERE role = 'worker' LOOP
    PERFORM public.recompute_worker_stats(r.id);
  END LOOP;
END $$;
