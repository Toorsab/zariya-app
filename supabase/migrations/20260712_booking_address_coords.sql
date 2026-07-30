-- ============================================================================
-- Zariya — Save booking address coordinates for worker navigation
-- The app already fetches GPS coordinates during the customer's address step
-- (for reverse-geocoding into a readable address text), but was discarding
-- them afterward — only the text address made it to the bookings table.
-- This adds columns to actually save them, so the worker side can show a
-- map + route + ETA to the job (previously workers only saw plain text).
-- ============================================================================

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS address_lat double precision,
  ADD COLUMN IF NOT EXISTS address_lng double precision;

-- Both nullable — older bookings made before this migration won't have
-- coordinates, and that's fine: the worker map screen falls back to
-- "coordinates not available for this booking" rather than breaking.
