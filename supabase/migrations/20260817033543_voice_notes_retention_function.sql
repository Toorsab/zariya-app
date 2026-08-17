CREATE OR REPLACE FUNCTION public.expire_old_voice_notes()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Delete the actual audio files from storage for voice messages older
  -- than the 30-day retention window. voice_url stores the storage PATH
  -- (matches storage.objects.name), not a signed/public URL.
  DELETE FROM storage.objects
  WHERE bucket_id = 'chat-voice-notes'
    AND name IN (
      SELECT voice_url
      FROM public.messages
      WHERE message_type = 'voice'
        AND voice_url IS NOT NULL
        AND created_at < now() - interval '30 days'
    );

  -- Null out voice_url so the app renders "Voice message expired" (see
  -- MessageBubble.js) instead of a broken play button. The message row
  -- itself is kept so chat history doesn't show a gap.
  UPDATE public.messages
  SET voice_url = NULL
  WHERE message_type = 'voice'
    AND voice_url IS NOT NULL
    AND created_at < now() - interval '30 days';
END;
$$;

-- Runs daily at 03:00 UTC (~08:00 PKT) — off-peak for Pakistan users.
SELECT cron.schedule(
  'expire-old-voice-notes-daily',
  '0 3 * * *',
  $$SELECT public.expire_old_voice_notes();$$
);
