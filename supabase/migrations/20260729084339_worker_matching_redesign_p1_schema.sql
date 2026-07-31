-- Worker Matching Redesign — Phase 1: additive schema only.
-- Nothing removed/renamed. Zero rows currently have worker_id IS NULL
-- (verified before this migration), so nothing existing is affected.

-- 1. Allow the new terminal state.
ALTER TABLE public.bookings DROP CONSTRAINT bookings_status_check;
ALTER TABLE public.bookings ADD CONSTRAINT bookings_status_check
  CHECK (status = ANY (ARRAY['pending'::text,'accepted'::text,'on_the_way'::text,
    'arrived'::text,'in_progress'::text,'completed'::text,'cancelled'::text,'unmatched'::text]));

-- 2. New bookings columns (all nullable/defaulted — no backfill needed).
ALTER TABLE public.bookings
  ADD COLUMN current_batch_number integer NOT NULL DEFAULT 1,
  ADD COLUMN batch_started_at timestamptz,
  ADD COLUMN movement_reminder_sent boolean NOT NULL DEFAULT false;

-- 3. booking_offers — the new table tracking who was offered what, when.
CREATE TABLE public.booking_offers (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id    uuid NOT NULL REFERENCES public.bookings(id),
  worker_id     uuid NOT NULL REFERENCES public.profiles(id),
  batch_number  integer NOT NULL,
  offered_at    timestamptz NOT NULL DEFAULT now(),
  status        text NOT NULL DEFAULT 'pending'
                CHECK (status = ANY (ARRAY['pending','accepted','rejected','expired'])),
  responded_at  timestamptz,
  UNIQUE (booking_id, worker_id)  -- never offer the same worker twice for one job
);

CREATE INDEX booking_offers_worker_pending_idx ON public.booking_offers (worker_id, status);
CREATE INDEX booking_offers_booking_batch_idx ON public.booking_offers (booking_id, batch_number);

ALTER TABLE public.booking_offers ENABLE ROW LEVEL SECURITY;

-- SELECT only — every write happens through SECURITY DEFINER functions
-- below (accept/reject RPCs, the batch-progression cron), never direct
-- REST inserts/updates. No INSERT/UPDATE/DELETE policy is granted to
-- authenticated/anon at all, by design.
CREATE POLICY booking_offers_select_worker ON public.booking_offers
  FOR SELECT USING (worker_id = auth.uid());

CREATE POLICY booking_offers_select_customer ON public.booking_offers
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.bookings b WHERE b.id = booking_offers.booking_id AND b.customer_id = auth.uid())
  );

CREATE POLICY booking_offers_select_admin ON public.booking_offers
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND (p.role = 'admin' OR p.is_admin = true))
  );

-- 4. New admin-configurable settings, same key-value pattern as
--    worker_search_radius_km.
INSERT INTO public.platform_settings (setting_key, setting_value) VALUES
  ('worker_offer_batch_wait_minutes', '2'),
  ('worker_offer_batch_size', '4')
ON CONFLICT (setting_key) DO NOTHING;
