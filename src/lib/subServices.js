import { supabase } from './supabase';
import { logSupabaseError } from '../utils/errors';
import { retryAsync } from '../utils/retry';

// ─────────────────────────────────────────────────────────
// In-memory cache, keyed by `${serviceType}::${columns}` — 5 minutes.
//
// sub_services is admin-managed catalog data (price list per service),
// same class of "rarely changes, fetched on every screen visit" data as
// services.js/settings.js already cache — this was the one gap: both
// BookingScreen.js and CustomerHomeScreen.js were hitting the DB fresh
// on every single service selection, even reselecting the same service
// twice in one session.
//
// Keying by the exact column-selection string (not just serviceType)
// means each caller's API response shape is preserved exactly as before
// — this does NOT unify the two callers onto one shared column set,
// it just avoids a duplicate network round-trip when the same
// (service_type, columns) pair is requested again within the TTL.
// ─────────────────────────────────────────────────────────
const _cache = new Map(); // key -> { data, time }
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes — sub_services changes rarely, but admin edits (price changes) shouldn't take too long to show up

export async function fetchSubServices(serviceType, columns, { forceRefresh = false } = {}) {
  const cacheKey = `${serviceType}::${columns}`;
  const now = Date.now();
  const cached = _cache.get(cacheKey);

  if (!forceRefresh && cached && (now - cached.time) < CACHE_TTL_MS) {
    return { data: cached.data, error: null, fromCache: true };
  }

  const { data, error } = await retryAsync(
    () => supabase
      .from('sub_services')
      .select(columns)
      .eq('service_type', serviceType)
      .eq('is_active', true)
      .order('sort_order'),
    3
  );

  if (error) {
    logSupabaseError(error, 'fetchSubServices');
    // On error, serve stale cache if we have any rather than an empty list
    // — better to show slightly-stale prices than nothing.
    if (cached) return { data: cached.data, error, fromCache: true };
    return { data: [], error, fromCache: false };
  }

  _cache.set(cacheKey, { data: data || [], time: now });
  return { data: data || [], error: null, fromCache: false };
}

/** Invalidate all cached sub_services (call after admin edits pricing) */
export function invalidateSubServicesCache() {
  _cache.clear();
}
