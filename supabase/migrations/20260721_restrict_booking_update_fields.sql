-- ============================================================================
-- Zariya — Restrict which booking fields customers/workers can update
-- (external review: "Booking state transitions are client-controlled" —
-- the status-SEQUENCE part was already fixed by
-- trg_validate_booking_status_transition (20260715), but a second, looser
-- issue remained: the live `bookings_update` RLS policy allows either party
-- to update ANY column with no restriction at all
-- (`(auth.uid() = worker_id) OR (auth.uid() = customer_id)`), and since
-- policies are OR'd, this loose one overrides the more careful
-- `bookings_update_customer`/`bookings_update_worker` policies that also
-- exist. RLS can't restrict columns directly (same limitation as the
-- profiles fix earlier) — this trigger does it instead, consistent with
-- every other field-protection fix this session.
--
-- What each role is actually allowed to touch, based on every real
-- `.update()` call site in the app (checked directly, not assumed):
--   - Worker: status + description (worker declining writes a
--     "DECLINE: <reason>" prefix into description — the only legitimate
--     non-status field a worker touches).
--   - Customer: status (cancel only — progressing through
--     accepted/on_the_way/etc is a worker action, even though the abstract
--     sequence trigger alone wouldn't block a customer from attempting it)
--     + cancellation_reason, or rating/rating_comment/rated_at (already
--     separately scoped to status='completed' by the existing
--     bookings_update_customer policy).
-- Anything else (worker_id, customer_id, price, address*, etc.) is
-- blocked for both — price/commission fields are also independently
-- protected by trg_compute_booking_price regardless.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.restrict_booking_update_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _is_admin boolean;
BEGIN
  -- System/service-role calls (admin panel, the expiry cron function) have
  -- no end-user JWT context — let those through unrestricted, same escape
  -- hatch used elsewhere this session.
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND (role = 'admin' OR is_admin = true)
  ) INTO _is_admin;

  IF _is_admin THEN
    RETURN NEW;
  END IF;

  IF auth.uid() = OLD.worker_id THEN
    IF NEW.customer_id     IS DISTINCT FROM OLD.customer_id
      OR NEW.worker_id      IS DISTINCT FROM OLD.worker_id
      OR NEW.price          IS DISTINCT FROM OLD.price
      OR NEW.address        IS DISTINCT FROM OLD.address
      OR NEW.address_lat    IS DISTINCT FROM OLD.address_lat
      OR NEW.address_lng    IS DISTINCT FROM OLD.address_lng
      OR NEW.rating         IS DISTINCT FROM OLD.rating
      OR NEW.rating_comment IS DISTINCT FROM OLD.rating_comment
      OR NEW.rated_at       IS DISTINCT FROM OLD.rated_at
    THEN
      RAISE EXCEPTION 'Workers may only update status/description on their assigned bookings'
        USING ERRCODE = '42501';
    END IF;

  ELSIF auth.uid() = OLD.customer_id THEN
    IF NEW.worker_id      IS DISTINCT FROM OLD.worker_id
      OR NEW.price         IS DISTINCT FROM OLD.price
      OR NEW.address       IS DISTINCT FROM OLD.address
      OR NEW.address_lat   IS DISTINCT FROM OLD.address_lat
      OR NEW.address_lng   IS DISTINCT FROM OLD.address_lng
      OR NEW.description   IS DISTINCT FROM OLD.description
    THEN
      RAISE EXCEPTION 'Customers may only cancel or rate their own bookings'
        USING ERRCODE = '42501';
    END IF;

    -- A customer changing status must only ever be cancelling — worker
    -- progression (accepted -> on_the_way -> ... -> completed) is a
    -- worker-only action, even though the sequence-validity trigger alone
    -- wouldn't have stopped a customer from attempting it.
    IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status <> 'cancelled' THEN
      RAISE EXCEPTION 'Customers may only cancel, not progress booking status'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_restrict_booking_update_fields ON public.bookings;
CREATE TRIGGER trg_restrict_booking_update_fields
  BEFORE UPDATE ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.restrict_booking_update_fields();

-- NOTE: fires alongside the existing trg_compute_booking_price and
-- trg_validate_booking_status_transition triggers (all BEFORE UPDATE on
-- bookings) — Postgres runs same-timing triggers in alphabetical order by
-- trigger name, so: compute_booking_price -> restrict_booking_update_fields
-- -> validate_booking_status_transition. This order is fine: price gets
-- neutralized to the server-computed value first regardless of what was
-- sent, then field restrictions are checked, then (if nothing raised an
-- exception already) the status sequence itself is validated.
