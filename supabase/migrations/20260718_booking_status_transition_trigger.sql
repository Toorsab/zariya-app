-- ============================================================================
-- Zariya — Server-side booking status transition validation (verified-bugs
-- pass, external review item: "Booking state transitions are client-controlled")
--
-- Previously, status changes (pending → accepted → on_the_way → arrived →
-- in_progress → completed) were only guided by the app's own UI/logic — a
-- modified client could send an UPDATE attempting an invalid jump like
-- pending → completed directly, or move status backward, with nothing on
-- the server rejecting it. This trigger enforces the same sequence the app
-- already follows (see NEXT_STATUS in WorkerHomeScreen.js) at the database
-- level, so it holds even against a client that doesn't play by the rules.
--
-- Rules enforced:
--   - Updates that don't change status at all (editing rating, address,
--     etc.) are untouched — validation only runs when status actually changes.
--   - 'completed' and 'cancelled' are terminal — nothing can change status
--     away from them once reached.
--   - 'cancelled' is reachable from any non-terminal state (matches how
--     customer-cancel, worker-decline, and auto-expiry all already work).
--   - Every other transition must follow the exact forward sequence — no
--     skipping steps, no moving backward.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.validate_booking_status_transition()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _valid_next text;
BEGIN
  -- Not a status change — nothing to validate.
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  -- Terminal states never transition further.
  IF OLD.status IN ('completed', 'cancelled') THEN
    RAISE EXCEPTION 'Booking status "%" is terminal — cannot change to "%"', OLD.status, NEW.status
      USING ERRCODE = '23514';
  END IF;

  -- Cancellation allowed from any non-terminal state.
  IF NEW.status = 'cancelled' THEN
    RETURN NEW;
  END IF;

  -- Otherwise must follow the exact documented sequence.
  _valid_next := CASE OLD.status
    WHEN 'pending'     THEN 'accepted'
    WHEN 'accepted'    THEN 'on_the_way'
    WHEN 'on_the_way'  THEN 'arrived'
    WHEN 'arrived'     THEN 'in_progress'
    WHEN 'in_progress' THEN 'completed'
    ELSE NULL
  END;

  IF NEW.status IS DISTINCT FROM _valid_next THEN
    RAISE EXCEPTION 'Invalid booking status transition: "%" -> "%" (only "%" is allowed next)',
      OLD.status, NEW.status, COALESCE(_valid_next, 'nothing')
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_booking_status_transition ON public.bookings;
CREATE TRIGGER trg_validate_booking_status_transition
  BEFORE UPDATE ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_booking_status_transition();

-- NOTE: this trigger applies to ALL updates, including ones made via the
-- admin panel (which uses the service_role key — triggers still fire
-- regardless of role, only RLS is bypassed by service_role, not triggers).
-- Nothing in the admin panel currently appears to change booking status
-- directly based on this session's review of it, but test admin panel
-- booking-related actions after applying this, and report back if anything
-- that used to work now throws a transition error.
