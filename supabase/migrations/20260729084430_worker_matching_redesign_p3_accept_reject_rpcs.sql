-- The atomic accept: single conditional UPDATE (WHERE worker_id IS NULL in
-- the same statement as the write), not a SELECT-then-UPDATE — that's the
-- whole point, per the design doc's own reasoning about the race window.
CREATE OR REPLACE FUNCTION public.accept_booking_offer(p_booking_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _worker_id uuid := auth.uid();
  _updated_id uuid;
BEGIN
  IF _worker_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.booking_offers
    WHERE booking_id = p_booking_id AND worker_id = _worker_id AND status = 'pending'
  ) THEN
    RETURN jsonb_build_object('won', false, 'reason', 'no_pending_offer');
  END IF;

  PERFORM set_config('app.accepting_offer', 'on', true);

  UPDATE public.bookings
  SET worker_id = _worker_id, status = 'accepted'
  WHERE id = p_booking_id AND worker_id IS NULL
  RETURNING id INTO _updated_id;

  PERFORM set_config('app.accepting_offer', 'off', true);

  IF _updated_id IS NULL THEN
    -- Someone else's accept landed first in the race — mark this worker's
    -- own offer expired too so it stops showing on their screen.
    UPDATE public.booking_offers
    SET status = 'expired', responded_at = now()
    WHERE booking_id = p_booking_id AND worker_id = _worker_id AND status = 'pending';
    RETURN jsonb_build_object('won', false, 'reason', 'already_taken');
  END IF;

  -- This worker won: mark their offer accepted, expire every other
  -- still-pending offer for this booking (this is what makes the job
  -- disappear from the other batch members' screens via realtime).
  UPDATE public.booking_offers
  SET status = CASE WHEN worker_id = _worker_id THEN 'accepted' ELSE 'expired' END,
      responded_at = now()
  WHERE booking_id = p_booking_id AND status = 'pending';

  RETURN jsonb_build_object('won', true);
END;
$function$;

REVOKE ALL ON FUNCTION public.accept_booking_offer(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.accept_booking_offer(uuid) TO authenticated;

-- Explicit decline — worker taps "reject" rather than letting it expire.
-- Only ever touches this worker's own offer row; job stays live for the
-- rest of the current batch / progresses to the next batch normally.
CREATE OR REPLACE FUNCTION public.reject_booking_offer(p_booking_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  UPDATE public.booking_offers
  SET status = 'rejected', responded_at = now()
  WHERE booking_id = p_booking_id AND worker_id = auth.uid() AND status = 'pending';
END;
$function$;

REVOKE ALL ON FUNCTION public.reject_booking_offer(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reject_booking_offer(uuid) TO authenticated;
