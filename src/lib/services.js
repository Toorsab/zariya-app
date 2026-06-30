import { supabase } from './supabase';
import { logSupabaseError } from '../utils/errors';
import { retryAsync } from '../utils/retry';

// ─────────────────────────────────────────────────────────
// In-memory cache  (10 minutes per app session)
// ─────────────────────────────────────────────────────────
let _cachedServices = null;
let _cacheTime = 0;
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

// Used only when DB is unreachable AND cache is cold
export const FALLBACK_SERVICES = [
  { service_type: 'electrician', display_name: 'Electrician', icon: '⚡', color_hex: '#FEF3DC', accent_hex: '#F5A623', sort_order: 0, is_active: true },
  { service_type: 'plumber',     display_name: 'Plumber',     icon: '🔧', color_hex: '#DBEAFE', accent_hex: '#3B82F6', sort_order: 1, is_active: true },
  { service_type: 'ac_technician', display_name: 'AC Technician', icon: '❄️', color_hex: '#DCFCE7', accent_hex: '#22C55E', sort_order: 2, is_active: true },
];

/**
 * Fetch active services from DB (with 10-min in-memory cache).
 * Falls back to FALLBACK_SERVICES on network/DB error.
 *
 * @param {boolean} forceRefresh  Set true to bypass cache
 * @returns {Promise<Array>}
 */
export async function fetchServices(forceRefresh = false) {
  const now = Date.now();

  if (!forceRefresh && _cachedServices && (now - _cacheTime) < CACHE_TTL_MS) {
    return _cachedServices;
  }

  try {
    const { data, error } = await retryAsync(
      () => supabase
        .from('services')
        .select('service_type, display_name, icon, color_hex, accent_hex, sort_order, is_active')
        .eq('is_active', true)
        .order('sort_order'),
      3
    );

    if (error || !data || data.length === 0) {
      logSupabaseError(
        error || { message: 'services table returned empty data' },
        'fetchServices — falling back to hardcoded list'
      );
      _cachedServices = FALLBACK_SERVICES;
      _cacheTime = now;
      return FALLBACK_SERVICES;
    }

    _cachedServices = data;
    _cacheTime = now;
    return data;
  } catch (e) {
    logSupabaseError({ message: e?.message }, 'fetchServices exception — falling back to hardcoded list');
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
      key:    found.service_type,
      label:  found.display_name,
      icon:   found.icon,
      color:  found.color_hex,
      accent: found.accent_hex,
    };
  }
  // Safe fallback for unknown / future service types
  return {
    key:    serviceType || 'unknown',
    label:  serviceType ? serviceType.replace(/_/g, ' ') : 'Service',
    icon:   '🔧',
    color:  '#F7F6F2',
    accent: '#F5A623',
  };
}
