-- ============================================================================
-- Zariya — Tighten chat-voice-notes bucket to private (verified-bugs pass)
--
-- The original 20260707_chat_voice_notes.sql made this bucket public,
-- reasoned as "not sensitive like CNIC docs." On review that reasoning was
-- weak — voice messages are private conversation between a customer and
-- worker (same as the messages table's text rows, which ARE RLS-protected),
-- and booking_id (used in the storage path) isn't treated as a secret
-- elsewhere in this app (it's also the Agora call channel name). Anyone who
-- obtained a booking_id could listen to that booking's voice messages
-- without being a party to it. This migration switches to the same
-- private + signed-URL pattern already used for CNIC/dispute photos.
-- ============================================================================

-- Make the bucket private.
UPDATE storage.buckets SET public = false WHERE id = 'chat-voice-notes';

-- Drop the old "anyone can read" policy.
DROP POLICY IF EXISTS chat_voice_notes_select_public ON storage.objects;

-- Replace with a membership-checked SELECT policy — same shape as the
-- existing INSERT policy, so only the booking's own customer/worker can
-- read (and therefore generate a signed URL for) a voice note.
DROP POLICY IF EXISTS chat_voice_notes_select_own_bookings ON storage.objects;
CREATE POLICY chat_voice_notes_select_own_bookings ON storage.objects
  FOR SELECT USING (
    bucket_id = 'chat-voice-notes'
    AND EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id::text = (storage.foldername(name))[1]
        AND (b.customer_id = auth.uid() OR b.worker_id = auth.uid())
    )
  );

-- NOTE: existing voice_url values in the messages table (from before this
-- migration) are full public URLs, not just storage paths — they'll stop
-- working once the bucket goes private. This only affects messages sent
-- before this migration runs; new ones (after the accompanying app update)
-- store just the path and generate a signed URL at playback time.
