-- ══════════════════════════════════════════════════════════════
-- Migration: App branding, admin-configurable
-- ══════════════════════════════════════════════════════════════
-- Adds a public storage bucket for branding image uploads (logo/icon),
-- and seeds the platform_settings keys the admin panel's new "Branding"
-- tab reads/writes and the app (src/context/BrandingProvider.js) fetches
-- at startup.
--
-- Two categories, because of a real platform constraint:
--   • branding_logo_url / branding_primary_color / branding_app_name /
--     branding_bg_color — picked up LIVE by the running app (in-app logo,
--     loading screen, brand accent color) — no rebuild needed.
--   • branding_icon_url — the OS-level app icon / Android adaptive icon.
--     These are compiled into the native binary; changing this value only
--     takes effect after running `npm run pull-branding` and shipping a
--     new build (see scripts/pull-branding-assets.js + DEPLOYMENT.md).
--     There is no way around this on either platform — it's not a Zariya
--     limitation, Play Store/App Store both require it.

-- Same public/RLS-open bucket pattern as sub-service-images
-- (20260816142857_create_sub_service_images_bucket.sql) — small
-- admin-uploaded marketing/brand images, not user PII, safe to be public.
INSERT INTO storage.buckets (id, name, public)
VALUES ('branding-assets', 'branding-assets', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "branding_assets_select_public"
ON storage.objects FOR SELECT
USING (bucket_id = 'branding-assets');

CREATE POLICY "branding_assets_insert_auth"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'branding-assets' AND auth.role() = 'authenticated');

CREATE POLICY "branding_assets_update_auth"
ON storage.objects FOR UPDATE
USING (bucket_id = 'branding-assets' AND auth.role() = 'authenticated');

CREATE POLICY "branding_assets_delete_auth"
ON storage.objects FOR DELETE
USING (bucket_id = 'branding-assets' AND auth.role() = 'authenticated');

-- Empty string = "not set, app/admin falls back to the bundled defaults"
-- (see src/lib/settings.js defaults + AuthLogo.js/BrandSplash.js fallback
-- to the local require()'d assets when these are blank).
INSERT INTO public.platform_settings (setting_key, setting_value)
VALUES
  ('branding_app_name',      ''),
  ('branding_primary_color', ''),
  ('branding_bg_color',      ''),
  ('branding_logo_url',      ''),
  ('branding_icon_url',      '')
ON CONFLICT (setting_key) DO NOTHING;
