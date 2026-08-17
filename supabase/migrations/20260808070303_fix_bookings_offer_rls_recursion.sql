-- ============================================================================
-- Zariya — Fix: infinite recursion (42P17) in `bookings` RLS
--
-- Root cause: 20260802100000_fix_bookings_select_for_pending_offer_worker.sql
-- added a SELECT policy on `bookings` that subqueries `booking_offers`:
--
--   bookings_select_pending_offer_worker:
--     EXISTS (SELECT 1 FROM booking_offers bo WHERE bo.booking_id = bookings.id ...)
--
-- But `booking_offers` already has its OWN policy that subqueries `bookings`:
--
--   booking_offers_select_customer:
--     EXISTS (SELECT 1 FROM bookings b WHERE b.id = booking_offers.booking_id
--             AND b.customer_id = auth.uid())
--
-- Postgres has to evaluate booking_offers' RLS to resolve the bookings
-- policy's EXISTS subquery, which in turn has to re-evaluate bookings' RLS
-- -> infinite loop -> 42P17. Confirmed live in Sentry (REACT-NATIVE-H,
-- 100+ events, CustomerHome: fetchActiveBooking failing in production).
--
-- Fix: replace the direct cross-table subquery in the bookings policy with
-- a SECURITY DEFINER helper function. SECURITY DEFINER functions run with
-- the privileges of their owner and do not re-trigger RLS evaluation on the
-- calling role's session the way a plain subquery embedded in another
-- table's policy does — breaking the cycle. Same pattern already used by
-- accept_booking_offer() / reject_booking_offer() in this codebase.
-- ============================================================================

DROP POLICY IF EXISTS bookings_select_pending_offer_worker ON public.bookings;

CREATE OR REPLACE FUNCTION public.worker_has_pending_offer(p_booking_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.booking_offers bo
    WHERE bo.booking_id = p_booking_id
      AND bo.worker_id = auth.uid()
      AND bo.status = 'pending'
  );
$function$;

REVOKE ALL ON FUNCTION public.worker_has_pending_offer(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.worker_has_pending_offer(uuid) TO authenticated;

CREATE POLICY bookings_select_pending_offer_worker ON public.bookings
FOR SELECT
USING (
  public.worker_has_pending_offer(bookings.id)
);
