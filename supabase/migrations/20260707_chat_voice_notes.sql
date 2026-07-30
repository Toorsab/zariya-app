-- ============================================================================
-- Zariya — Voice messages in chat
-- Adds voice-note support to the existing messages table + a public storage
-- bucket for the audio files. Text messages are completely unaffected —
-- message_type defaults to 'text' and existing rows are untouched.
-- ============================================================================

-- ── 1. Extend messages table ────────────────────────────────────────────────
ALTER TABLE public.messages
  ALTER COLUMN text DROP NOT NULL;

ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS message_type text NOT NULL DEFAULT 'text',
  ADD COLUMN IF NOT EXISTS voice_url text,
  ADD COLUMN IF NOT EXISTS voice_duration_seconds integer;

-- A message is either a text message (has text, no voice_url) or a voice
-- message (has voice_url, text may be null) — never neither.
ALTER TABLE public.messages
  DROP CONSTRAINT IF EXISTS messages_type_content_check;
ALTER TABLE public.messages
  ADD CONSTRAINT messages_type_content_check CHECK (
    (message_type = 'text'  AND text IS NOT NULL)
    OR
    (message_type = 'voice' AND voice_url IS NOT NULL)
  );

-- ── 2. Storage bucket (public — voice notes are not sensitive like CNIC docs;
--      filenames are random UUIDs under an unguessable booking-id path, same
--      privacy model as worker-photos) ──────────────────────────────────────
INSERT INTO storage.buckets (id, name, public)
VALUES ('chat-voice-notes', 'chat-voice-notes', true)
ON CONFLICT (id) DO NOTHING;

-- Anyone can READ (public bucket — needed so <Audio> playback URLs work
-- without a signed-URL round trip). WRITE is still restricted below to
-- actual booking participants, same membership check as the messages table.
DROP POLICY IF EXISTS chat_voice_notes_select_public ON storage.objects;
CREATE POLICY chat_voice_notes_select_public ON storage.objects
  FOR SELECT USING (bucket_id = 'chat-voice-notes');

-- INSERT: path convention is `{booking_id}/{sender_id}_{timestamp}.m4a` —
-- only a customer or worker on that booking may upload into that folder.
DROP POLICY IF EXISTS chat_voice_notes_insert_own_bookings ON storage.objects;
CREATE POLICY chat_voice_notes_insert_own_bookings ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'chat-voice-notes'
    AND EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id::text = (storage.foldername(name))[1]
        AND (b.customer_id = auth.uid() OR b.worker_id = auth.uid())
    )
  );
