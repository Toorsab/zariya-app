-- ============================================================================
-- Zariya — In-app chat (simple, booking-scoped)
-- Customer <-> Worker text messages tied to a single booking.
-- Chat is only meaningful while a booking is active; access is enforced by RLS
-- so only that booking's customer and worker can read/write its messages.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.messages (
  id          uuid NOT NULL DEFAULT gen_random_uuid(),
  booking_id  uuid NOT NULL,
  sender_id   uuid NOT NULL,
  text        text NOT NULL,
  created_at  timestamp with time zone DEFAULT now(),
  read_at     timestamp with time zone,
  CONSTRAINT messages_pkey PRIMARY KEY (id),
  CONSTRAINT messages_booking_id_fkey FOREIGN KEY (booking_id)
    REFERENCES public.bookings(id) ON DELETE CASCADE,
  CONSTRAINT messages_sender_id_fkey FOREIGN KEY (sender_id)
    REFERENCES public.profiles(id)
);

-- Fast lookup of a booking's messages in chronological order,
-- and fast unread counting.
CREATE INDEX IF NOT EXISTS messages_booking_created_idx
  ON public.messages (booking_id, created_at);
CREATE INDEX IF NOT EXISTS messages_unread_idx
  ON public.messages (booking_id, sender_id, read_at);

-- ----------------------------------------------------------------------------
-- Row Level Security: only the booking's customer or worker can see/send.
-- ----------------------------------------------------------------------------
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

-- Helper predicate reused by policies: is auth.uid() a party to this booking?
-- (customer_id or worker_id on the referenced booking)

-- SELECT: can read messages of bookings you are part of
DROP POLICY IF EXISTS messages_select_own_bookings ON public.messages;
CREATE POLICY messages_select_own_bookings ON public.messages
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = messages.booking_id
        AND (b.customer_id = auth.uid() OR b.worker_id = auth.uid())
    )
  );

-- INSERT: can send a message only if you are a party to the booking AND
-- you are the sender (no spoofing another sender_id).
DROP POLICY IF EXISTS messages_insert_own_bookings ON public.messages;
CREATE POLICY messages_insert_own_bookings ON public.messages
  FOR INSERT WITH CHECK (
    sender_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = messages.booking_id
        AND (b.customer_id = auth.uid() OR b.worker_id = auth.uid())
    )
  );

-- UPDATE: only used to mark the OTHER party's messages as read.
-- You may update rows of a booking you're part of, but not your own sent rows.
DROP POLICY IF EXISTS messages_update_mark_read ON public.messages;
CREATE POLICY messages_update_mark_read ON public.messages
  FOR UPDATE USING (
    sender_id <> auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = messages.booking_id
        AND (b.customer_id = auth.uid() OR b.worker_id = auth.uid())
    )
  );

-- ----------------------------------------------------------------------------
-- Realtime: stream new messages to connected clients.
-- FIX: same idempotency issue/fix as 20260704_calls.sql — see its comment
-- for the full explanation.
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
  END IF;
END $$;
