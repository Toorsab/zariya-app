-- Audit fix: unauthenticated website visitors got "Workers couldn't be
-- loaded" on the booking page because `anon` was missing SELECT on the
-- specific worker-browsing columns the query needs. This was a side
-- effect of the earlier PII-leak lockdown (table-level grant removed,
-- column-level grants only re-added for `authenticated`, not `anon`).
-- These are the same non-sensitive columns already granted to
-- `authenticated` for the same worker-listing query — no phone, email,
-- CNIC, coordinates, or push token included.
grant select (id, name, service_type, city, is_available, is_verified, avg_rating, profile_photo_url)
  on public.profiles to anon;
