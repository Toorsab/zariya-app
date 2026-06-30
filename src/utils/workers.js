import { supabase } from '../lib/supabase';
import { logSupabaseError } from './errors';
import { fetchPlatformSettings } from '../lib/settings';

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
 *   1. Must be available (is_available = true) and match service_type
 *   2. Prefer verified workers (is_verified = true) over unverified
 *   3. If customerLat/customerLng are provided AND the worker has a
 *      last known location (profiles.last_lat / last_lng), prefer the
 *      nearest worker.
 *   4. Otherwise, prefer the highest-rated worker (average of
 *      bookings.rating across their completed bookings).
 *   5. Tie-break: fewest currently active (non-completed, non-cancelled)
 *      bookings, so workers aren't overloaded.
 *   6. Final tie-break: most recently created profile (proxy for most
 *      recently active, since this schema has no last_active_at column).
 *
 * NOTE: profiles.last_lat / last_lng are optional. If your `profiles`
 * table doesn't have them yet, distance-based ranking is simply skipped
 * and the function falls back to rating-based ranking. To enable
 * distance-based assignment, run this migration in Supabase:
 *
 *   alter table profiles add column if not exists last_lat double precision;
 *   alter table profiles add column if not exists last_lng double precision;
 *   alter table profiles add column if not exists location_updated_at timestamptz;
 *
 * @param {string} serviceType - e.g. 'electrician' | 'plumber' | 'ac_technician'
 * @param {{ lat: number, lng: number } | null} customerLocation - optional
 * @returns {Promise<{ worker: object|null, error: object|null }>}
 */
export async function selectBestWorker(serviceType, customerLocation = null, radiusKm = null) {
  // 1. Fetch all available, matching workers in one query (filtering pushed to DB).
  const { data: workers, error: workersError } = await supabase
    .from('profiles')
    .select('id, name, phone, service_type, is_available, is_verified, avg_rating, city, last_lat, last_lng, created_at')
    .eq('role', 'worker')
    .eq('service_type', serviceType)
    .eq('is_available', true);

  if (workersError) {
    logSupabaseError(workersError, 'selectBestWorker: fetching available workers');
    return { worker: null, error: workersError };
  }

  if (!workers || workers.length === 0) {
    return { worker: null, error: null };
  }

  // Filter by search radius if customer location is provided
  // Reads worker_search_radius_km from platform_settings (admin-controlled)
  let filteredWorkers = workers;
  if (customerLocation) {
    try {
      const settings = await fetchPlatformSettings();
      const settingsRadiusKm = parseFloat(settings.worker_search_radius_km || '10');
      const workersWithLocation = workers.filter(w =>
        typeof w.last_lat === 'number' && typeof w.last_lng === 'number'
      );
      if (workersWithLocation.length > 0) {
        // Only apply radius filter when we have location data for workers
        filteredWorkers = workers.filter(w => {
          if (typeof w.last_lat !== 'number' || typeof w.last_lng !== 'number') {
            // No location data — include them (don't incorrectly exclude)
            return true;
          }
          const dist = distanceKm(customerLocation.lat, customerLocation.lng, w.last_lat, w.last_lng);
          return dist <= settingsRadiusKm;
        });
        // If radius filtering eliminated everyone, fall back to all workers
        if (filteredWorkers.length === 0) filteredWorkers = workers;
      }
    } catch (_) { /* settings fetch failed — proceed without radius filter */ }
  }
  const finalWorkers = filteredWorkers;

  // 2. Fetch all bookings for these workers in one query, to compute
  //    rating averages and active-booking counts without N+1 queries.
  const workerIds = workers.map((w) => w.id); // fetch bookings for ALL workers first
  const { data: bookings, error: bookingsError } = await supabase
    .from('bookings')
    .select('worker_id, status, rating')
    .in('worker_id', workerIds);

  if (bookingsError) {
    // Not fatal — we can still rank workers without booking history,
    // just without rating/load awareness. Log and continue.
    logSupabaseError(bookingsError, 'selectBestWorker: fetching worker bookings');
  }

  const ratingSums = {};
  const ratingCounts = {};
  const activeCounts = {};
  const ACTIVE_STATUSES = ['pending', 'accepted', 'on_the_way', 'arrived', 'in_progress'];

  (bookings || []).forEach((b) => {
    if (b.rating) {
      ratingSums[b.worker_id] = (ratingSums[b.worker_id] || 0) + b.rating;
      ratingCounts[b.worker_id] = (ratingCounts[b.worker_id] || 0) + 1;
    }
    if (ACTIVE_STATUSES.includes(b.status)) {
      activeCounts[b.worker_id] = (activeCounts[b.worker_id] || 0) + 1;
    }
  });

  const scored = finalWorkers.map((w) => {
    const avgRating = ratingCounts[w.id] ? ratingSums[w.id] / ratingCounts[w.id] : 0;
    const activeCount = activeCounts[w.id] || 0;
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
      isVerified: !!w.is_verified,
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
    // Verified workers first
    if (a.isVerified !== b.isVerified) return a.isVerified ? -1 : 1;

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
