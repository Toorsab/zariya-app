import React, { useState, useEffect, useRef } from 'react';
import {
  View, TouchableOpacity, StyleSheet, ActivityIndicator, SafeAreaView,
} from 'react-native';
import Mapbox from '@rnmapbox/maps';
import * as Location from 'expo-location';
import { logSupabaseError } from '../../utils/errors';
import { fetchRoute, MAPBOX_STYLE_URL } from '../../lib/mapbox';
import { Text, Card, Icon } from '../../components/ui';
import OfflineBanner from '../../components/OfflineBanner';
import { colors, spacing, radii } from '../../theme/tokens';
import { useScreenTracking } from '../../hooks/useScreenTracking';

const LOCATION_WATCH_INTERVAL_MS = 3000; // worker's own dot on this screen — a bit less frequent than the customer's, this is a focused single-purpose screen
const ROUTE_REFRESH_INTERVAL_MS = 15000; // matches the polling cadence used elsewhere for worker→customer tracking

// Full-screen map: worker's own live location + the customer's booking
// address as a destination pin + a route line + ETA/distance. Reached from
// WorkerHomeScreen's "🗺️ Route Dekhein" button on an active job card —
// the symmetric counterpart to the customer's tracking-mode Home screen
// (customer sees the worker moving; this is the worker seeing where to go).
export default function WorkerNavigationMap({ route, navigation }) {
  const { customerName, destLat, destLng, address } = route.params || {};
  const hasDestination = typeof destLat === 'number' && typeof destLng === 'number';
  // route.params here is customerName/destLat/destLng/address only —
  // WorkerHomeScreen never passes a bookingId to this screen — so there is
  // no real booking id to report. Previously this sent the customer's raw
  // street address mislabeled as `booking_id`, which was both a wrong
  // value and a privacy leak into analytics.
  const { reportLoaded } = useScreenTracking('WorkerNavigationMap');

  const [myLocation, setMyLocation] = useState(null);
  // BUG FIX (verified-bugs pass): updateRoute below was only recreated when
  // myLocation flipped null↔non-null (dep array used !!myLocation), so the
  // setInterval kept calling a closure frozen on the worker's STARTING
  // position forever — route/ETA never updated as the worker actually moved,
  // even though the worker's own dot on the map moved correctly (that part
  // reads state directly in render, not through this stale closure). Same
  // ref-mirroring fix as CallProvider.js's callRef and the customer tracking
  // screen's liveCoordsRef.
  const myLocationRef = useRef(null);
  useEffect(() => { myLocationRef.current = myLocation; }, [myLocation]);
  const [routeCoords, setRouteCoords] = useState([]);
  const [etaMinutes, setEtaMinutes] = useState(null);
  const [distanceKm, setDistanceKm] = useState(null);
  const [loadingRoute, setLoadingRoute] = useState(true);

  const cameraRef = useRef(null);
  const watchRef = useRef(null);
  const routeIntervalRef = useRef(null);
  const hasCenteredOnce = useRef(false);

  // Watch the worker's own live location on this screen.
  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted' || !isMounted) return;
        watchRef.current = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, timeInterval: LOCATION_WATCH_INTERVAL_MS, distanceInterval: 10 },
          (position) => {
            if (!isMounted) return;
            const next = { latitude: position.coords.latitude, longitude: position.coords.longitude };
            setMyLocation(next);
            if (!hasCenteredOnce.current && !hasDestination) {
              hasCenteredOnce.current = true;
              cameraRef.current?.setCamera({ centerCoordinate: [next.longitude, next.latitude], zoomLevel: 15, animationDuration: 500 });
            }
          }
        );
      } catch (err) {
        logSupabaseError({ message: err?.message || 'Location watch failed' }, 'WorkerNavigationMap: watchPositionAsync');
      }
    })();
    return () => {
      isMounted = false;
      watchRef.current?.remove();
    };
    // hasDestination derives from route.params, which never change after
    // this screen is pushed (no setParams call anywhere) — safe to omit
    // functionally, included here only to satisfy the lint rule.
  }, [hasDestination]);

  // Fetch/refresh the route + frame the camera whenever we have both points.
  useEffect(() => {
    const updateRoute = async () => {
      const myCoords = myLocationRef.current;
      if (!myCoords || !hasDestination) return;
      const dest = { latitude: destLat, longitude: destLng };
      const { coordinates, durationMinutes, distanceKm: km, error } = await fetchRoute(myCoords, dest);
      setLoadingRoute(false);
      if (!error) {
        setRouteCoords(coordinates);
        setEtaMinutes(durationMinutes);
        setDistanceKm(km);
      }
      if (cameraRef.current) {
        const lats = [myCoords.latitude, dest.latitude];
        const lngs = [myCoords.longitude, dest.longitude];
        cameraRef.current.fitBounds(
          [Math.max(...lngs), Math.max(...lats)],
          [Math.min(...lngs), Math.min(...lats)],
          [80, 60, 260, 60],
          800
        );
      }
    };

    if (myLocation && hasDestination) {
      updateRoute();
      routeIntervalRef.current = setInterval(updateRoute, ROUTE_REFRESH_INTERVAL_MS);
    } else if (!hasDestination) {
      setLoadingRoute(false);
    }

    return () => {
      if (routeIntervalRef.current) clearInterval(routeIntervalRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!myLocation, hasDestination]);

  const destCoordinate = hasDestination ? [destLng, destLat] : null;

  return (
    <View style={styles.container}>
      <Mapbox.MapView style={StyleSheet.absoluteFill} styleURL={MAPBOX_STYLE_URL || Mapbox.StyleURL.Dark} logoEnabled={false} attributionEnabled={false} compassEnabled={false}>
        <Mapbox.Camera ref={cameraRef} centerCoordinate={destCoordinate || [67.0011, 24.8607]} zoomLevel={hasDestination ? 12 : 5} />

        {myLocation && (
          <Mapbox.PointAnnotation id="worker-me-dot" coordinate={[myLocation.longitude, myLocation.latitude]}>
            <View style={styles.myDotOuter}>
              <View style={styles.myDotInner} />
            </View>
          </Mapbox.PointAnnotation>
        )}

        {destCoordinate && (
          <Mapbox.PointAnnotation id="destination-pin" coordinate={destCoordinate}>
            <View style={styles.destPinOuter}>
              <Icon name="map-pin" size="lg" color="danger" />
            </View>
          </Mapbox.PointAnnotation>
        )}

        {routeCoords.length > 0 && (
          <Mapbox.ShapeSource
            id="workerRouteSource"
            shape={{ type: 'Feature', geometry: { type: 'LineString', coordinates: routeCoords.map(c => [c.longitude, c.latitude]) } }}
          >
            <Mapbox.LineLayer id="workerRouteLine" style={{ lineColor: colors.brand.default, lineWidth: 4, lineCap: 'round', lineJoin: 'round' }} />
          </Mapbox.ShapeSource>
        )}
      </Mapbox.MapView>

      <View style={styles.offlineBannerOverlay}>
        <OfflineBanner />
      </View>

      <SafeAreaView style={styles.topBar} pointerEvents="box-none">
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Icon name="chevron-left" size="md" color="primary" />
        </TouchableOpacity>
      </SafeAreaView>

      <SafeAreaView style={styles.bottomCard} pointerEvents="box-none">
        <Card variant="dark" style={styles.card}>
          {!hasDestination ? (
            <Text variant="body" style={{ color: colors.text.muted, lineHeight: 20 }}>
              Exact coordinates aren't saved for this booking (the customer entered the address manually) —
              please navigate using the address below: {address || '—'}
            </Text>
          ) : (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: spacing.xs }}>
                <Icon name="user" size="xs" color="muted" />
                <Text variant="bodyStrong" style={{ color: colors.text.inverse }}>
                  {' '}{customerName || 'Customer'} ki taraf
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
                <Icon name="map-pin" size="xs" color="muted" />
                <Text variant="caption" style={{ color: colors.text.muted, lineHeight: 18, flex: 1 }} numberOfLines={2}>
                  {' '}{address}
                </Text>
              </View>
              {loadingRoute ? (
                <ActivityIndicator color={colors.brand.default} style={{ marginTop: spacing.md }} />
              ) : etaMinutes != null ? (
                <View style={styles.etaRow}>
                  <View style={styles.etaBox}>
                    <Text style={styles.etaValue}>{etaMinutes} min</Text>
                    <Text variant="caption" style={{ color: colors.text.muted, marginTop: 2 }}>ETA</Text>
                  </View>
                  {distanceKm != null && (
                    <View style={styles.etaBox}>
                      <Text style={styles.etaValue}>{distanceKm} km</Text>
                      <Text variant="caption" style={{ color: colors.text.muted, marginTop: 2 }}>Distance</Text>
                    </View>
                  )}
                </View>
              ) : (
                <Text variant="caption" style={{ color: colors.text.muted, marginTop: spacing.md }}>
                  Could not load route — will retry shortly.
                </Text>
              )}
            </>
          )}
        </Card>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface.darkBg },
  offlineBannerOverlay: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 20 },
  myDotOuter: {
    width: 26, height: 26, borderRadius: 13,
    backgroundColor: 'rgba(245,166,35,0.25)',
    alignItems: 'center', justifyContent: 'center',
  },
  myDotInner: {
    width: 14, height: 14, borderRadius: 7,
    backgroundColor: colors.brand.default, borderWidth: 2, borderColor: colors.text.inverse,
  },
  destPinOuter: {
    width: 34, height: 34, alignItems: 'center', justifyContent: 'center',
  },
  topBar: { position: 'absolute', top: 0, left: 0, right: 0 },
  backBtn: {
    marginTop: spacing.sm, marginLeft: spacing.lg, width: 42, height: 42, borderRadius: 21,
    backgroundColor: colors.surface.darkCard, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: colors.surface.darkAlt,
  },
  backBtnText: { color: colors.text.inverse, fontSize: 24, fontWeight: '700', marginTop: -2 },
  bottomCard: { position: 'absolute', bottom: 0, left: 0, right: 0 },
  card: { margin: spacing.lg, padding: spacing.xl },
  etaRow: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg },
  etaBox: { flex: 1, backgroundColor: colors.surface.dark, borderRadius: radii.md, padding: spacing.lg, alignItems: 'center' },
  etaValue: { color: colors.brand.default, fontSize: 20, fontWeight: '800' },
});
