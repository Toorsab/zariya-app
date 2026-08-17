-- Dual-write: derive city_id/service_id from the existing city/service_type
-- text fields automatically on every INSERT or UPDATE, via trigger rather
-- than editing every client call site individually. This is deliberately
-- more robust than app-side dual-write: it covers all 3 signup paths in
-- AuthContext.js (signUp, verifySignupOtp, completeOAuthProfile), the
-- admin panel (confirmed via grep: it doesn't currently write city/
-- service_type on profiles, but will be covered automatically if it ever
-- does), and any future write path — impossible to miss one and silently
-- drift, which is exactly what dual-write is meant to prevent.
--
-- If the text value doesn't match any row in cities/services (e.g. an
-- unlisted city string, or NULL), the corresponding *_id column is left
-- alone rather than nulled out — never destroys a previously-set link.

CREATE OR REPLACE FUNCTION public.sync_profile_city_service_ids()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.city IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.city IS DISTINCT FROM OLD.city) THEN
    SELECT id INTO NEW.city_id FROM public.cities WHERE name = NEW.city;
  END IF;

  IF NEW.service_type IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.service_type IS DISTINCT FROM OLD.service_type) THEN
    SELECT id INTO NEW.service_id FROM public.services WHERE service_type = NEW.service_type;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_profile_city_service_ids ON public.profiles;
CREATE TRIGGER trg_sync_profile_city_service_ids
  BEFORE INSERT OR UPDATE OF city, service_type ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_profile_city_service_ids();

-- Same for bookings.service_type -> bookings.service_id (bookings has no
-- city column, per the original doc's own note — city enforcement for
-- matching uses the customer's profile.city_id, not a per-booking city).
CREATE OR REPLACE FUNCTION public.sync_booking_service_id()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.service_type IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.service_type IS DISTINCT FROM OLD.service_type) THEN
    SELECT id INTO NEW.service_id FROM public.services WHERE service_type = NEW.service_type;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_booking_service_id ON public.bookings;
CREATE TRIGGER trg_sync_booking_service_id
  BEFORE INSERT OR UPDATE OF service_type ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_booking_service_id();
