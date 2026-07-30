import { supabase } from '../lib/supabase';
import { logSupabaseError } from './errors';

/**
 * Haversine distance in km between two lat/lng points.
 */
function distanceKm(lat1, lng1, lat2, lng2) {
  const toRad = (v) => (v * Math.PI) / 180;
  const R = 6371; // Earth radius in km
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * selectBestWorker
 * ------------------------------------------------------------------
 * Picks the best available worker for a given service type, using a
 * deterministic priority order instead of "first row returned by DB":
 *
 *   1. Must be available (is_available = true), CNIC-verified
 *      (is_verified = true — HARD requirement, not just a preference:
 *      an unverified worker is never matched, no fallback), and match
 *      service_type
 *   2. If customerLat/customerLng are provided AND the worker has a
 *      last known location (profiles.last_lat / last_lng), prefer the
 *      nearest worker.
 *   3. Otherwise, prefer the highest-rated worker (average of
 *      bookings.rating across their completed bookings).
 *   4. Tie-break: fewest currently active (non-completed, non-cancelled)
 *      bookings, so workers aren't overloaded.
 *   5. Final tie-break: most recently created profile (proxy for most
 *      recently active, since this schema has no last_active_at column).
 *
 * NOTE: profiles.last_lat / last_lng / location_updated_at now exist on
 * the live DB (confirmed + location_updated_at added via migration
 * 20260722_profile_location_columns.sql — see that file for why it was
 * missing and how it was confirmed). Distance-based ranking is active
 * whenever a worker has a recent last_lat/last_lng; falls back to
 * rating-based ranking only when a worker has never had a successful
 * location write (e.g. never granted location permission).
 *
 * @param {string} serviceType - e.g. 'electrician' | 'plumber' | 'ac_technician'
 * @param {{ lat: number, lng: number } | null} customerLocation - optional
 * @param {number|null} radiusKm - optional distance preference (not a hard filter)
 * @param {string|null} customerCityId - profiles.city_id of the requesting
 *   customer. C1 fix: when provided, ONLY workers in the same city are
 *   matched — this is a hard filter (unlike radiusKm), same tier as
 *   is_verified above. When null (customer has no city_id yet — e.g. their
 *   profile.city text didn't match a row in `cities`, or predates this
 *   column), the filter is skipped and a warning is logged rather than
 *   returning zero workers outright; tightening that to fail-closed is a
 *   separate product decision, not bundled into this change.
 * @returns {Promise<{ worker: object|null, error: object|null }>}
 */
export async function selectBestWorker(serviceType, customerLocation = null, radiusKm = null, customerCityId = null) {
  // 1. Fetch all available, VERIFIED, matching workers in one query
  //    (filtering pushed to DB). is_verified is a hard filter here — an
  //    unverified worker (CNIC not yet approved by admin) is never
  //    returned, even if no other worker is available in the area.
  //    city_id is the same tier (C1 fix) — a Lahore customer should never
  //    be matched to a Karachi worker, silently or otherwise.
  //
  // avg_rating / active_booking_count are now maintained server-side by
  // a trigger on bookings (trg_recompute_worker_stats, migration
  // p1_maintain_worker_stats_via_trigger) — this used to also fetch
  // every booking for every candidate worker here and recompute both
  // values live in JS on every single match. That redundant query is
  // gone; the columns below are already correct.
  if (!customerCityId) {
    logSupabaseError(
      { message: 'selectBestWorker called with no customerCityId — city filter skipped' },
      'selectBestWorker'
    );
  }

  let query = supabase
    .from('profiles')
    .select('id, name, service_type, is_available, is_verified, avg_rating, active_booking_count, city, city_id, last_lat, last_lng, created_at')
    .eq('role', 'worker')
    .eq('service_type', serviceType)
    .eq('is_available', true)
    .eq('is_verified', true);

  if (customerCityId) {
    query = query.eq('city_id', customerCityId);
  }

  const { data: workers, error: workersError } = await query;

  if (workersError) {
    logSupabaseError(workersError, 'selectBestWorker: fetching available workers');
    return { worker: null, error: workersError };
  }

  if (!workers || workers.length === 0) {
    return { worker: null, error: null };
  }

  const scored = workers.map((w) => {
    const avgRating = Number(w.avg_rating ?? 0);
    const activeCount = Number(w.active_booking_count ?? 0);
    let distance = null;
    if (
      customerLocation &&
      typeof w.last_lat === 'number' &&
      typeof w.last_lng === 'number'
    ) {
      distance = distanceKm(customerLocation.lat, customerLocation.lng, w.last_lat, w.last_lng);
    }
    return {
      worker: w,
      avgRating,
      activeCount,
      distance,
      createdAt: w.created_at ? new Date(w.created_at).getTime() : 0,
    };
  });

  // 2b. Filter by radius if provided AND workers have location data
  let candidates = scored;
  if (radiusKm && radiusKm > 0) {
    const withLocation = scored.filter(s => s.distance !== null);
    if (withLocation.length > 0) {
      // Only apply radius filter if at least some workers have location data
      const inRadius = withLocation.filter(s => s.distance <= radiusKm);
      candidates = inRadius.length > 0 ? inRadius : withLocation; // fallback: nearest even if outside radius
    }
    // If no workers have location data, skip radius filter
  }

  // 3. Sort by priority order described above.
  candidates.sort((a, b) => {
    // If we have distance data for both, nearest wins
    if (a.distance !== null && b.distance !== null && a.distance !== b.distance) {
      return a.distance - b.distance;
    }
    // If only one has distance data, prefer the one we can locate
    if (a.distance !== null && b.distance === null) return -1;
    if (a.distance === null && b.distance !== null) return 1;

    // Otherwise rank by rating (higher first)
    if (a.avgRating !== b.avgRating) return b.avgRating - a.avgRating;

    // Tie-break: fewer active bookings (less overloaded) first
    if (a.activeCount !== b.activeCount) return a.activeCount - b.activeCount;

    // Final tie-break: most recently created/active profile first
    return b.createdAt - a.createdAt;
  });

  return { worker: candidates.length > 0 ? candidates[0].worker : null, error: null };
}
