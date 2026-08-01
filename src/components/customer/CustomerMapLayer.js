import React from 'react';
import { View, StyleSheet, Text } from 'react-native';
import Mapbox from '@rnmapbox/maps';
import { colors, spacing } from '../../theme/tokens';
import { EmptyState } from '../../components/ui';

// Extracted 1:1 from CustomerHomeScreen.js's <Mapbox.MapView> block. Takes
// the already-computed coordinates as props — does not fetch or watch
// location itself. cameraRef must be forwarded from the parent screen
// (Mapbox.Camera's imperative API is how the screen's GPS-watch effect
// and tracking-poll effect both drive the camera).
export default function CustomerMapLayer({
  cameraRef,
  fallbackCenter,
  fallbackZoom,
  liveCoords,
  workerLocation,
  routeCoords,
  activeBooking,
}) {
  const showEmptyState = !activeBooking && !liveCoords && !workerLocation && !routeCoords.length;

  return (
    <Mapbox.MapView
      style={StyleSheet.absoluteFill}
      styleURL={Mapbox.StyleURL.Dark}
      logoEnabled={false}
      attributionEnabled={false}
      compassEnabled={false}
    >
      <Mapbox.Camera
        ref={cameraRef}
        centerCoordinate={fallbackCenter}
        zoomLevel={fallbackZoom}
      />

      {liveCoords && (
        <Mapbox.PointAnnotation
          id="customer-live-dot"
          coordinate={[liveCoords.longitude, liveCoords.latitude]}
        >
          <View style={styles.liveDotOuter}>
            <View style={styles.liveDotInner} />
          </View>
        </Mapbox.PointAnnotation>
      )}

      {workerLocation && (
        <Mapbox.PointAnnotation
          id="worker-live-dot"
          coordinate={[workerLocation.longitude, workerLocation.latitude]}
        >
          <View style={styles.workerDotOuter}>
            <Text style={styles.workerDotIcon}>🔧</Text>
          </View>
        </Mapbox.PointAnnotation>
      )}

      {routeCoords.length > 0 && (
        <Mapbox.ShapeSource
          id="routeSource"
          shape={{
            type: 'Feature',
            geometry: {
              type: 'LineString',
              coordinates: routeCoords.map(c => [c.longitude, c.latitude]),
            },
          }}
        >
          <Mapbox.LineLayer
            id="routeLine"
            style={{ lineColor: colors.brand.default, lineWidth: 4, lineCap: 'round', lineJoin: 'round' }}
          />
        </Mapbox.ShapeSource>
      )}

      {showEmptyState && (
        <View style={styles.emptyOverlay}>
          <EmptyState
            icon="📍"
            title="Service Select Karein"
            desc="Neche service choose karein taake nearby workers dikhain"
            fullScreen={false}
          />
        </View>
      )}
    </Mapbox.MapView>
  );
}

const styles = StyleSheet.create({
  liveDotOuter: {
    width: 26, height: 26, borderRadius: 13,
    backgroundColor: 'rgba(245,166,35,0.25)',
    alignItems: 'center', justifyContent: 'center',
  },
  liveDotInner: {
    width: 14, height: 14, borderRadius: 7,
    backgroundColor: colors.brand.default,
    borderWidth: 2, borderColor: colors.text.inverse,
  },
  workerDotOuter: {
    width: 34, height: 34, borderRadius: 17,
    backgroundColor: colors.text.primary, borderWidth: 2, borderColor: colors.brand.default,
    alignItems: 'center', justifyContent: 'center',
  },
  workerDotIcon: { fontSize: 16 },
  emptyOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
});