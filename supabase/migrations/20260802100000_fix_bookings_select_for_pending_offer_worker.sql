-- ============================================================================
-- Zariya — Fix: workers with a pending booking_offers can't see the booking
-- (critical bug, "Naye Offers" silently broken)
--
-- Root cause: the base `bookings` table RLS (set up via Dashboard, not
-- migrations — see 20260720_profile_privilege_and_pii_fix.sql comment) only
-- allows `auth.uid() = worker_id OR auth.uid() = customer_id`. But
-- bookings.worker_id is NULL until an offer is *accepted* (that's the whole
-- point of the booking_offers redesign — see WORKER_MATCHING_REDESIGN.md).
-- So a worker who has a pending offer is neither the customer nor the
-- (not yet assigned) worker, and the nested embed in
-- WorkerHomeScreen.js's fetchOfferedJobs():
--
--   .from('booking_offers')
--   .select('id, booking_id, offered_at, booking:booking_id(*, customer:customer_id(name))')
--
-- silently returns `booking: null` for every row (Postgrest embeds are
-- governed by the embedded table's OWN RLS, not booking_offers' policy).
-- The client then does `.filter(o => o.booking?.status === 'pending')`,
-- which drops every offer since `o.booking` is always null. Net effect:
-- no worker ever sees "🔔 Naye Offers", even though the batch-matching
-- cron is creating offers correctly server-side.
--
-- Fix: additive SELECT policy (RLS policies are OR'd) — a worker can see a
-- booking if they currently hold a pending offer on it. Scoped tightly to
-- status = 'pending' so a worker can't see bookings from offers they've
-- already lost/expired out of.
-- ============================================================================

CREATE POLICY bookings_select_pending_offer_worker ON public.bookings
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.booking_offers bo
    WHERE bo.booking_id = bookings.id
      AND bo.worker_id = auth.uid()
      AND bo.status = 'pending'
  )
);
