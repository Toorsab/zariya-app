import { supabase } from './supabase';
import { logSupabaseError } from '../utils/errors';
import { retryAsync } from '../utils/retry';
// NOTE ON THEMING: this file is a plain data/cache module (not a React
// component), so it can't call the useTheme() hook — hooks only work
// inside a component's render. FALLBACK_SERVICES/getServiceMeta's colors
// are just icon-chip tint hints for the rare "DB unreachable" fallback
// path, not real UI surface theming, so they intentionally stay on the
// static (light) palette rather than reacting to Light/Dark/System.
import { colors } from '../theme/tokens'; // ─────────────────────────────────────────────────────────
// In-memory cache  (10 minutes per app session)
// ─────────────────────────────────────────────────────────
let _cachedServices = null;
let _cacheTime = 0;
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

// Used only when DB is unreachable AND cache is cold
export const FALLBACK_SERVICES = [{
  service_type: 'electrician',
  display_name: 'Electrician',
  icon: '⚡',
  color_hex: colors.brand.light,
  accent_hex: colors.brand.default,
  sort_order: 0,
  is_active: true
}, {
  service_type: 'plumber',
  display_name: 'Plumber',
  icon: '🔧',
  color_hex: colors.semantic.infoLight,
  accent_hex: colors.semantic.info,
  sort_order: 1,
  is_active: true
}, {
  service_type: 'ac_technician',
  display_name: 'AC Technician',
  icon: '❄️',
  color_hex: colors.semantic.successLight,
  accent_hex: colors.semantic.success,
  sort_order: 2,
  is_active: true
}];

/**
 * Fetch active services from DB (with 10-min in-memory cache).
 * Falls back to FALLBACK_SERVICES on network/DB error.
 *
 * @param {boolean} forceRefresh  Set true to bypass cache
 * @returns {Promise<Array>}
 */
export async function fetchServices(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && _cachedServices && now - _cacheTime < CACHE_TTL_MS) {
    return _cachedServices;
  }
  try {
    const {
      data,
      error
    } = await retryAsync(() => supabase.from('services').select('service_type, display_name, icon, color_hex, accent_hex, sort_order, is_active').eq('is_active', true).order('sort_order'), 3);
    if (error || !data || data.length === 0) {
      logSupabaseError(error || {
        message: 'services table returned empty data'
      }, 'fetchServices — falling back to hardcoded list');
      _cachedServices = FALLBACK_SERVICES;
      _cacheTime = now;
      return FALLBACK_SERVICES;
    }
    _cachedServices = data;
    _cacheTime = now;
    return data;
  } catch (e) {
    logSupabaseError({
      message: e?.message
    }, 'fetchServices exception — falling back to hardcoded list');
    _cachedServices = FALLBACK_SERVICES;
    _cacheTime = now;
    return FALLBACK_SERVICES;
  }
}

/** Invalidate cache (call after admin updates services table) */
export function invalidateServicesCache() {
  _cachedServices = null;
  _cacheTime = 0;
}

// ─────────────────────────────────────────────────────────
// service_type → Feather icon name
// ─────────────────────────────────────────────────────────
// The `icon` column in the `services` table stores an emoji (⚡ 🔧 ❄️ …)
// meant for admin-side display. Rendering that emoji directly in the app
// (as raw Text, or worse, passed as the `name` prop into the Feather-based
// <Icon> component) is what caused the inconsistent, screen-to-screen
// "some icons look different / render broken" look — emoji glyphs aren't
// Feather icon names, so <Icon name="⚡" /> has no matching glyph, and raw
// emoji Text doesn't match the stroke-based Feather style used everywhere
// else (e.g. the worker navbar). This map gives every screen a single,
// consistent Feather icon per service type instead.
const SERVICE_ICON_NAMES = {
  electrician: 'zap',
  plumber: 'tool',
  ac_technician: 'wind'
};
const DEFAULT_SERVICE_ICON_NAME = 'grid';

/**
 * Look up the Feather icon name for a service_type, for use with the
 * shared <Icon> component. Always returns a valid Feather name.
 *
 * @param {string} serviceType e.g. 'electrician'
 * @returns {string}
 */
export function getServiceIconName(serviceType) {
  return SERVICE_ICON_NAMES[serviceType] || DEFAULT_SERVICE_ICON_NAME;
}

/**
 * Look up display metadata for a given service_type key.
 * Always returns a safe fallback so callers don't need to null-check.
 *
 * @param {Array}  services    Array from fetchServices()
 * @param {string} serviceType e.g. 'electrician'
 * @returns {{ key, label, icon, color, accent }}
 */
export function getServiceMeta(services, serviceType) {
  const found = (services || []).find(s => s.service_type === serviceType);
  if (found) {
    return {
      key: found.service_type,
      label: found.display_name,
      icon: found.icon,
      iconName: getServiceIconName(found.service_type),
      color: found.color_hex,
      accent: found.accent_hex
    };
  }
  // Safe fallback for unknown / future service types
  return {
    key: serviceType || 'unknown',
    label: serviceType ? serviceType.replace(/_/g, ' ') : 'Service',
    icon: '🔧',
    iconName: DEFAULT_SERVICE_ICON_NAME,
    color: colors.surface.background,
    accent: colors.brand.default
  };
}