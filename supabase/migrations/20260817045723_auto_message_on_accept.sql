-- ============================================================================
-- Auto chat message on job acceptance
-- ----------------------------------------------------------------------------
-- Product decision (toor): the old generic "🚗 Worker aa raha hai" push
-- notification (sent on the on_the_way status change — see STATUS_LABELS in
-- supabase/functions/send-push-notification/index.ts, entry removed there in
-- the same change as this migration) is replaced with a REAL chat message
-- that the worker's acceptance sends automatically, as if the worker typed
-- it themselves. This message:
--   1. Shows up in the actual chat thread (customer can see it, reply to it).
--   2. Flows through the existing messages-INSERT push-notification trigger
--      (trg_push_notification_message / notify_push_on_new_message, see
--      20260725100000_message_push_notifications.sql), which now shows the
--      real message text in the notification (see the same edge-function
--      change referenced above) instead of a generic system label.
-- Net effect: customer gets ONE notification when a worker accepts — with
-- the worker's name and an actual readable message — instead of a separate
-- silent "accepted" push plus a later generic "on the way" push.
--
-- Only CREATE OR REPLACE on accept_booking_offer() — everything else in the
-- function (the race-safe conditional UPDATE, offer bookkeeping) is
-- unchanged from 20260729084430_worker_matching_redesign_p3_accept_reject_rpcs.sql,
-- only the message insert is new, added right before the final RETURN.
-- ============================================================================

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

  -- NEW: auto-send the "worker is on the way" message as a real chat
  -- message from the worker, right after they win the job. Inserting here
  -- (server-side, inside the same atomic function as the accept) means it
  -- fires exactly once per successful accept, regardless of which client
  -- called this RPC — no separate client-side call needed, and no risk of
  -- being skipped if the app is closed right after accepting.
  INSERT INTO public.messages (booking_id, sender_id, text, message_type)
  VALUES (
    p_booking_id,
    _worker_id,
    '🚗 Maine aapka kaam accept kar liya hai, main jald hi aapki location ki taraf rawana ho raha hoon!',
    'text'
  );

  RETURN jsonb_build_object('won', true);
END;
$function$;

REVOKE ALL ON FUNCTION public.accept_booking_offer(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.accept_booking_offer(uuid) TO authenticated;
