-- C2 fix: calls_update_parties and messages_update_mark_read had a USING
-- clause but no WITH CHECK, meaning a party could update ANY column
-- (including booking_id/callee_id on calls, or text/voice_url on messages)
-- as long as the row still matched USING afterward.

-- 1. calls_update_parties: re-verify booking membership on the NEW row,
--    not just caller/callee identity. Verified against CallProvider.js —
--    the app only ever updates {status, ended_at} on an existing call row,
--    never booking_id/caller_id/callee_id, so this is a no-op for all
--    legitimate app usage and only blocks the exploit path.
ALTER POLICY calls_update_parties ON public.calls
  WITH CHECK (
    (caller_id = auth.uid() OR callee_id = auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = calls.booking_id
        AND (b.customer_id = auth.uid() OR b.worker_id = auth.uid())
    )
  );

-- 2. messages_update_mark_read: RLS WITH CHECK can't express "only this
--    one column may change" directly, so enforce it via a trigger that
--    compares OLD vs NEW and rejects any change outside read_at.
CREATE OR REPLACE FUNCTION public.restrict_message_update_to_read_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.booking_id IS DISTINCT FROM OLD.booking_id
     OR NEW.sender_id IS DISTINCT FROM OLD.sender_id
     OR NEW.text IS DISTINCT FROM OLD.text
     OR NEW.message_type IS DISTINCT FROM OLD.message_type
     OR NEW.voice_url IS DISTINCT FROM OLD.voice_url
     OR NEW.voice_duration_seconds IS DISTINCT FROM OLD.voice_duration_seconds
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
  THEN
    RAISE EXCEPTION 'Only read_at may be updated on messages';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_restrict_message_update ON public.messages;
CREATE TRIGGER trg_restrict_message_update
  BEFORE UPDATE ON public.messages
  FOR EACH ROW
  EXECUTE FUNCTION public.restrict_message_update_to_read_at();
