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
