-- ============================================================================
-- Zariya — Typing indicators for chat
-- Separate table to track when users are typing in a booking chat.
-- TTL-based cleanup via pg_cron job (or simple on-disconnect cleanup).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.typing_indicators (
  booking_id uuid NOT NULL,
  user_id uuid NOT NULL,
  started_at timestamp with time zone DEFAULT now(),
  CONSTRAINT typing_indicators_pkey PRIMARY KEY (booking_id, user_id),
  CONSTRAINT typing_indicators_booking_fkey FOREIGN KEY (booking_id)
    REFERENCES public.bookings(id) ON DELETE CASCADE,
  CONSTRAINT typing_indicators_user_fkey FOREIGN KEY (user_id)
    REFERENCES public.profiles(id) ON DELETE CASCADE
);

-- Index for fast lookups
CREATE INDEX IF NOT EXISTS typing_indicators_booking_idx
  ON public.typing_indicators (booking_id);

-- RLS: only booking participants can see typing indicators
ALTER TABLE public.typing_indicators ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS typing_indicators_select_own_bookings ON public.typing_indicators;
CREATE POLICY typing_indicators_select_own_bookings ON public.typing_indicators
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = typing_indicators.booking_id
        AND (b.customer_id = auth.uid() OR b.worker_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS typing_indicators_upsert_own ON public.typing_indicators;
CREATE POLICY typing_indicators_upsert_own ON public.typing_indicators
  FOR INSERT WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = typing_indicators.booking_id
        AND (b.customer_id = auth.uid() OR b.worker_id = auth.uid())
    )
  );

-- Allow updating the timestamp (to extend the typing session)
DROP POLICY IF EXISTS typing_indicators_update_own ON public.typing_indicators;
CREATE POLICY typing_indicators_update_own ON public.typing_indicators
  FOR UPDATE USING (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = typing_indicators.booking_id
        AND (b.customer_id = auth.uid() OR b.worker_id = auth.uid())
    )
  );

-- Allow deleting own typing indicator (when stopped typing)
DROP POLICY IF EXISTS typing_indicators_delete_own ON public.typing_indicators;
CREATE POLICY typing_indicators_delete_own ON public.typing_indicators
  FOR DELETE USING (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = typing_indicators.booking_id
        AND (b.customer_id = auth.uid() OR b.worker_id = auth.uid())
    )
  );

-- Realtime: stream typing events
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'typing_indicators'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.typing_indicators;
  END IF;
END $$;

-- Cleanup function: remove stale typing indicators (older than 10 seconds)
-- Can be called via pg_cron every minute, or triggered on client disconnect
CREATE OR REPLACE FUNCTION public.cleanup_stale_typing_indicators()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
AS $$
  DELETE FROM public.typing_indicators
  WHERE started_at < now() - interval '10 seconds';
$$;

GRANT EXECUTE ON FUNCTION public.cleanup_stale_typing_indicators() TO authenticated;

-- NOTE: Add a pg_cron job to run cleanup_stale_typing_indicators() every minute
-- Example:
-- SELECT cron.schedule('cleanup-typing-indicators', '* * * * *', 'SELECT public.cleanup_stale_typing_indicators();');