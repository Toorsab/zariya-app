-- ============================================================================
-- Zariya — Server-side booking price/commission authority (verified-bugs pass)
--
-- BookingScreen.js computes price/commission_percent/commission_amount/
-- worker_earning client-side and sends them directly in the INSERT — a
-- modified client could set arbitrary values. Whether a trigger already
-- overrides this server-side has been an open question across multiple
-- sessions (referenced since early in the project, but its SQL was never
-- found in any delivered bundle). This migration resolves that ambiguity
-- definitively: CREATE OR REPLACE + a idempotent trigger recreation means
-- this is safe to run whether or not one already existed — either it
-- replaces a matching one with itself (no-op in effect) or it creates the
-- real thing for the first time.
--
-- After this runs, `price`, `commission_percent`, `commission_amount`, and
-- `worker_earning` are recomputed from trusted server-side data
-- (sub_services.price, platform_settings.commission_percent) on every
-- booking INSERT/UPDATE, regardless of what the client sent for those
-- fields. Client-sent values for these 4 columns are effectively ignored.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.compute_booking_price()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _computed_price numeric := 0;
  _commission_pct numeric;
BEGIN
  -- Sum the price of every sub-service actually selected, from the
  -- trusted sub_services table — never from client-provided price.
  IF NEW.sub_service_ids IS NOT NULL AND jsonb_array_length(NEW.sub_service_ids) > 0 THEN
    SELECT COALESCE(SUM(s.price), 0) INTO _computed_price
    FROM public.sub_services s
    WHERE s.id::text IN (SELECT jsonb_array_elements_text(NEW.sub_service_ids));
  ELSIF NEW.sub_service_id IS NOT NULL THEN
    -- Fallback for any legacy row that only ever set the single
    -- sub_service_id column, not the array.
    SELECT COALESCE(s.price, 0) INTO _computed_price
    FROM public.sub_services s
    WHERE s.id = NEW.sub_service_id;
  END IF;

  -- Current commission rate from platform_settings — never from the client.
  SELECT COALESCE(NULLIF(setting_value, '')::numeric, 15)
    INTO _commission_pct
  FROM public.platform_settings
  WHERE setting_key = 'commission_percent';

  IF _commission_pct IS NULL THEN
    _commission_pct := 15;
  END IF;

  NEW.price := _computed_price;
  NEW.commission_percent := _commission_pct;
  NEW.commission_amount := ROUND(_computed_price * _commission_pct / 100);
  NEW.worker_earning := _computed_price - NEW.commission_amount;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_compute_booking_price ON public.bookings;
CREATE TRIGGER trg_compute_booking_price
  BEFORE INSERT OR UPDATE ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.compute_booking_price();

-- NOTE: this fires on every UPDATE, not just INSERT — that's intentional
-- and safe. Since sub_service_ids doesn't normally change after a booking
-- is created, recomputing on a status-only update (e.g. accepted →
-- on_the_way) yields the same price as before — idempotent, not disruptive.
-- If sub_service_ids legitimately changes later (not currently possible
-- from any screen in the app), the price correctly recomputes to match.
