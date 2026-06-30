-- ══════════════════════════════════════════════════════════════
-- Migration: Connect admin settings to app + push notifications
-- ══════════════════════════════════════════════════════════════

-- push_token column for Expo push notifications
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS push_token text;

-- Ensure platform_settings has all required keys with defaults
INSERT INTO public.platform_settings (setting_key, setting_value)
VALUES
  ('job_request_expiry_mins', '3'),
  ('worker_search_radius_km', '10'),
  ('feature_auto_assign',      'false')
ON CONFLICT (setting_key) DO NOTHING;
