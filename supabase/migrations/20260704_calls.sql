-- ============================================================================
-- Zariya — Audio call signaling (Agora VoIP)
-- One row per call attempt, tied to a booking. Realtime lets the callee get an
-- incoming-call screen and lets both sides observe accept/decline/end.
-- The actual audio goes peer-to-peer through Agora; this table is ONLY the
-- ring/answer/hang-up signaling (no audio, no phone numbers).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.calls (
  id          uuid NOT NULL DEFAULT gen_random_uuid(),
  booking_id  uuid NOT NULL,
  caller_id   uuid NOT NULL,
  callee_id   uuid NOT NULL,
  channel     text NOT NULL,                 -- Agora channel name (= booking id)
  status      text NOT NULL DEFAULT 'ringing'
              CHECK (status = ANY (ARRAY['ringing','accepted','declined','ended','missed'])),
  created_at  timestamp with time zone DEFAULT now(),
  ended_at    timestamp with time zone,
  CONSTRAINT calls_pkey PRIMARY KEY (id),
  CONSTRAINT calls_booking_id_fkey FOREIGN KEY (booking_id)
    REFERENCES public.bookings(id) ON DELETE CASCADE,
  CONSTRAINT calls_caller_id_fkey FOREIGN KEY (caller_id)
    REFERENCES public.profiles(id),
  CONSTRAINT calls_callee_id_fkey FOREIGN KEY (callee_id)
    REFERENCES public.profiles(id)
);

CREATE INDEX IF NOT EXISTS calls_callee_status_idx ON public.calls (callee_id, status);
CREATE INDEX IF NOT EXISTS calls_booking_idx ON public.calls (booking_id);

-- ----------------------------------------------------------------------------
-- RLS: only the two parties of the call may see/insert/update it.
-- ----------------------------------------------------------------------------
ALTER TABLE public.calls ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS calls_select_parties ON public.calls;
CREATE POLICY calls_select_parties ON public.calls
  FOR SELECT USING (caller_id = auth.uid() OR callee_id = auth.uid());

-- INSERT: you can only start a call as yourself, and only for a booking you
-- are part of.
DROP POLICY IF EXISTS calls_insert_caller ON public.calls;
CREATE POLICY calls_insert_caller ON public.calls
  FOR INSERT WITH CHECK (
    caller_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = calls.booking_id
        AND (b.customer_id = auth.uid() OR b.worker_id = auth.uid())
    )
  );

-- UPDATE: either party may update status (accept / decline / end).
DROP POLICY IF EXISTS calls_update_parties ON public.calls;
CREATE POLICY calls_update_parties ON public.calls
  FOR UPDATE USING (caller_id = auth.uid() OR callee_id = auth.uid());

-- ----------------------------------------------------------------------------
-- Realtime: stream ring/answer/hang-up events.
-- FIX: ALTER PUBLICATION ... ADD TABLE has no "IF NOT EXISTS" equivalent in
-- Postgres, so re-running this migration (e.g. via `supabase db push` when
-- the CLI's migration history doesn't match what's actually been applied)
-- fails hard with "already member of publication" (42710) instead of
-- no-op'ing like every other statement in this file. Guarded with a DO
-- block that checks membership first.
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'calls'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.calls;
  END IF;
END $$;
