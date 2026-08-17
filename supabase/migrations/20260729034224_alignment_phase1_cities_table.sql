-- Alignment Plan Phase 1: cities table + profiles.city_id (nullable FK).
-- Purely additive — profiles.city (text) is untouched, every existing
-- screen keeps reading it exactly as before. This just gives a future
-- "Phase 2" (actual city-enforcement fix, C1) a real table to join
-- against and enforce with, instead of loose text.

CREATE TABLE IF NOT EXISTS public.cities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.cities ENABLE ROW LEVEL SECURITY;

CREATE POLICY cities_select_all ON public.cities
  FOR SELECT
  USING (true);

CREATE POLICY cities_write_admin ON public.cities
  FOR ALL
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND (role = 'admin' OR is_admin = true)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND (role = 'admin' OR is_admin = true)));

-- Seed with the app's existing canonical city list (src/lib/settings.js's
-- getEnabledCities() cityMap) — is_active mirrors the current live
-- platform_settings city_* flags (only Lahore is 'true' today), so this
-- table starts in sync with the existing feature-flag reality rather
-- than silently disagreeing with it from day one.
INSERT INTO public.cities (name, is_active, sort_order) VALUES
  ('Lahore', true, 1),
  ('Karachi', false, 2),
  ('Islamabad / Rawalpindi', false, 3),
  ('Faisalabad', false, 4),
  ('Peshawar', false, 5)
ON CONFLICT (name) DO NOTHING;

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS city_id uuid REFERENCES public.cities(id);
CREATE INDEX IF NOT EXISTS profiles_city_id_idx ON public.profiles (city_id);

-- One-time backfill for existing rows where profiles.city text has a
-- clean, unambiguous match (verified beforehand: live data is only
-- 'Lahore' and NULL today, so this backfills all 9 existing Lahore
-- workers/customers and leaves everything else untouched).
UPDATE public.profiles p
SET city_id = c.id
FROM public.cities c
WHERE p.city = c.name AND p.city_id IS NULL;
