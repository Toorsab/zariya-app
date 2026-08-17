// Mapbox — now used for BOTH the map display AND the Directions/route+ETA
// calculation (switched over from Google Maps for map display specifically
// because of a persistent, unresolved Google Cloud billing verification
// error [OR_BACR2_xx] that blocked getting a Maps SDK API key at all).
// Consolidating onto one provider also simplifies things — no more juggling
// two separate map-related API keys.
//
// Get a free access token at https://account.mapbox.com/access-tokens/
// (Mapbox's free tier: 100,000 Directions requests/month, generous for this
// use case — polling every ~15-20s per active booking. Map *display* has no
// metered limit worth worrying about at this app's scale either).
// SECURITY HARDENING: moved out of hardcoded source into .env (see
// .env.example) — same value, only the source changed. This is a public
// (`pk.`) Mapbox token, not a secret one, but env-based config still makes
// it easy to swap per environment and rotate without a code change.
export const MAPBOX_ACCESS_TOKEN = process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN;

// Custom brand-colored style published via Mapbox Studio (Standard basemap
// with a custom color theme — see EXPO_PUBLIC_MAPBOX_STYLE_URL in .env).
// Falls back to Mapbox's built-in Dark preset if the env var isn't set, so
// map screens never end up with an undefined styleURL.
export const MAPBOX_STYLE_URL = process.env.EXPO_PUBLIC_MAPBOX_STYLE_URL || null;

/**
 * Straight-line distance in meters between two lat/lng points (Haversine).
 * Used for GPS-radius status triggers (e.g. auto "arrived") where checking
 * on every ~3s location tick against the Directions API would mean a
 * network call that often — this is local, instant, and good enough for a
 * "worker's dot on the map" proximity radius (a straight-line approximation
 * is what "within N meters of the destination" means in practice here,
 * not driving distance).
 * @param {{latitude: number, longitude: number}} a
 * @param {{latitude: number, longitude: number}} b
 * @returns {number} distance in meters
 */
export function haversineMeters(a, b) {
  const R = 6371000; // Earth radius, meters
  const toRad = deg => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * Fetches a driving route between two points from Mapbox Directions API.
 *
 * @param {{latitude: number, longitude: number}} origin
 * @param {{latitude: number, longitude: number}} destination
 * @returns {Promise<{
 *   coordinates: {latitude: number, longitude: number}[],
 *   durationMinutes: number,
 *   distanceKm: number,
 *   error: object|null
 * }>}
 */
export async function fetchRoute(origin, destination) {
  if (!origin || !destination) {
    return { coordinates: [], durationMinutes: null, distanceKm: null, error: { message: 'Missing origin/destination' } };
  }
  if (!MAPBOX_ACCESS_TOKEN || MAPBOX_ACCESS_TOKEN === 'YOUR_MAPBOX_ACCESS_TOKEN_HERE') {
    return { coordinates: [], durationMinutes: null, distanceKm: null, error: { message: 'Mapbox access token not configured' } };
  }

  try {
    const coordsPath = `${origin.longitude},${origin.latitude};${destination.longitude},${destination.latitude}`;
    const url =
      `https://api.mapbox.com/directions/v5/mapbox/driving/${coordsPath}` +
      `?geometries=geojson&overview=full&access_token=${MAPBOX_ACCESS_TOKEN}`;

    const response = await fetch(url);
    const json = await response.json();

    if (!response.ok || !json.routes || json.routes.length === 0) {
      return {
        coordinates: [],
        durationMinutes: null,
        distanceKm: null,
        error: { message: json?.message || 'No route found' },
      };
    }

    const route = json.routes[0];
    // GeoJSON is [lng, lat] — react-native-maps Polyline wants {latitude, longitude}.
    const coordinates = route.geometry.coordinates.map(([lng, lat]) => ({
      latitude: lat,
      longitude: lng,
    }));

    return {
      coordinates,
      durationMinutes: Math.round(route.duration / 60),
      distanceKm: Math.round((route.distance / 1000) * 10) / 10,
      error: null,
    };
  } catch (err) {
    return {
      coordinates: [],
      durationMinutes: null,
      distanceKm: null,
      error: { message: err?.message || 'Route fetch failed' },
    };
  }
}
