-- Remove the "worker didn't move" auto-reset/reminder feature entirely
-- (product decision: if a worker never moves past 'accepted', the customer
-- can cancel it themselves via CancelBookingModal and file a dispute if
-- needed — no automatic 30/60-minute cron behavior is wanted).
--
-- This undoes the movement-reminder half of migration
-- 20260729190616_worker_matching_redesign_p5_accepted_at_and_movement_reminders.sql
-- while keeping everything else from that migration intact (accepted_at is
-- still a useful timestamp on its own; batch offers/accept/reject RPCs are
-- unrelated and untouched).
--
-- As a side effect this also removes the batch_number-reuse inconsistency
-- flagged in the audit (progress_booking_offer_batches treated a
-- reset-triggered NULL batch_started_at the same as a brand-new booking's
-- NULL batch_started_at, so the reused batch number never incremented) —
-- there's no more reset path setting batch_started_at back to NULL after a
-- booking has already been accepted, so that ambiguity can't occur anymore.

-- 1. Stop the 5-minute cron that ran the reminder/reset checks.
SELECT cron.unschedule('check-booking-movement-progress');

-- 2. Drop the function itself — nothing else calls it.
DROP FUNCTION IF EXISTS public.check_booking_movement_progress();

-- 3. Revert the status-transition trigger: 'accepted' -> 'pending' is no
--    longer a valid transition (back to what it was before the p5
--    migration — every other transition is unchanged).
CREATE OR REPLACE FUNCTION public.validate_booking_status_transition()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _valid_next text;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF OLD.status IN ('completed', 'cancelled') THEN
    RAISE EXCEPTION 'Booking status "%" is terminal — cannot change to "%"', OLD.status, NEW.status
      USING ERRCODE = '23514';
  END IF;

  IF NEW.status = 'cancelled' THEN
    RETURN NEW;
  END IF;

  IF OLD.status = 'pending' THEN
    IF NEW.status NOT IN ('accepted', 'unmatched') THEN
      RAISE EXCEPTION 'Invalid booking status transition: "%" -> "%" (only "accepted" or "unmatched" allowed next)',
        OLD.status, NEW.status USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  _valid_next := CASE OLD.status
    WHEN 'accepted'    THEN 'on_the_way'
    WHEN 'on_the_way'  THEN 'arrived'
    WHEN 'arrived'     THEN 'in_progress'
    WHEN 'in_progress' THEN 'completed'
    WHEN 'unmatched'   THEN NULL
    ELSE NULL
  END;

  IF NEW.status IS DISTINCT FROM _valid_next THEN
    RAISE EXCEPTION 'Invalid booking status transition: "%" -> "%" (only "%" is allowed next)',
      OLD.status, NEW.status, COALESCE(_valid_next, 'nothing')
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$function$;

-- 4. movement_reminder_sent column is left in place (harmless, unused going
--    forward) rather than dropped — dropping a column is a more invasive,
--    harder-to-reverse change than the product decision actually calls for.
