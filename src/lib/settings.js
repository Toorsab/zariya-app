import { supabase } from './supabase';
import { logSupabaseError } from '../utils/errors';
import { retryAsync } from '../utils/retry';

// Simple in-memory cache — valid for 5 minutes per app session
let _cachedSettings = null;
let _cacheTime = 0;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

export async function fetchPlatformSettings(forceRefresh = false) {
  const now = Date.now();

  // Return cached if still fresh
  if (!forceRefresh && _cachedSettings && (now - _cacheTime) < CACHE_TTL_MS) {
    return _cachedSettings;
  }

  const defaults = {
    commission_percent: '15',
    min_job_value: '0',
    worker_search_radius_km: '10',
    job_request_expiry_mins: '3',
    feature_new_registrations: 'true',
    feature_live_gps: 'true',
    feature_online_payments: 'false',
    feature_worker_reviews: 'true',
    feature_sms_notifications: 'false',
    feature_premium_subscriptions: 'false',
    feature_auto_assign: 'false',
    city_lahore: 'true',
    city_karachi: 'true',
    city_islamabad_rawalpindi: 'true',
    city_faisalabad: 'false',
    city_peshawar: 'false',
    // UX/Performance settings (Phase 4)
    location_watch_interval_ms: '1500',
    tracking_poll_interval_ms: '15000',
    queue_threshold_ms: '7200000', // 2 hours for scheduled bookings
    fallback_zoom: '11',
    live_zoom: '16',
    cache_ttl_ms: '300000', // 5 minutes
    upload_timeout_ms: '60000',
    api_timeout_ms: '15000',
    realtime_events_per_second: '10',
    startup_timeout_ms: '6000',
    onboarding_key: 'zariya_onboarding_done',
    // Branding (admin panel → "Branding" tab). Empty string = "not set,
    // use the bundled local asset/color instead" — see
    // src/context/BrandingProvider.js and AuthLogo.js/BrandSplash.js.
    branding_app_name: '',
    branding_primary_color: '',
    branding_bg_color: '',
    branding_logo_url: '',
    branding_icon_url: '',
  };

  try {
    // Idempotent read used to gate important behavior (registrations open,
    // min job value, feature flags) across many screens — worth a retry on
    // transient failure rather than silently falling back to defaults.
    const { data, error } = await retryAsync(
      () => supabase.from('platform_settings').select('setting_key, setting_value'),
      3
    );

    if (error || !data) {
      // BUG FIX: previously fell back to defaults with zero logging — a real
      // outage in platform_settings would be invisible. Now logged, while
      // still failing safe to defaults so the app stays usable.
      logSupabaseError(
        error || { message: 'platform_settings query returned no data' },
        'fetchPlatformSettings — falling back to defaults'
      );
      _cachedSettings = defaults;
      _cacheTime = now;
      return defaults;
    }

    const settings = { ...defaults };
    data.forEach(row => {
      if (row.setting_key) settings[row.setting_key] = row.setting_value;
    });

    _cachedSettings = settings;
    _cacheTime = now;
    return settings;
  } catch (e) {
    logSupabaseError({ message: e?.message }, 'fetchPlatformSettings exception — falling back to defaults');
    _cachedSettings = defaults;
    _cacheTime = now;
    return defaults;
  }
}

// Invalidate cache (call after admin saves settings)
export function invalidateSettingsCache() {
  _cachedSettings = null;
  _cacheTime = 0;
}

export function getEnabledCities(settings) {
  const cityMap = [
    { key: 'city_lahore', label: 'Lahore' },
    { key: 'city_karachi', label: 'Karachi' },
    { key: 'city_islamabad_rawalpindi', label: 'Islamabad / Rawalpindi' },
    { key: 'city_faisalabad', label: 'Faisalabad' },
    { key: 'city_peshawar', label: 'Peshawar' },
  ];
  return cityMap.filter(c => settings[c.key] === 'true').map(c => c.label);
}
