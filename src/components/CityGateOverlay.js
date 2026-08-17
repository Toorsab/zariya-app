import React from 'react';
import { View, StyleSheet } from 'react-native';
import { spacing } from '../theme/tokens';

// CityGateOverlay — full-screen blocking layer shown while the user still
// has no city set. Sits above everything else in the screen's z-order and
// swallows every touch (pointerEvents="auto" on the wrapper), so nothing
// underneath is reachable until a city is picked. Pairs with the
// `dimmed`/`pointerEvents="none"` treatment each home screen applies to
// its own content wrapper — see CustomerHomeScreen.js / WorkerHomeScreen.js.
//
// No native blur dependency (expo-blur isn't installed, and adding it
// would need a new EAS build) — a dark semi-transparent scrim gives the
// same "rest of the screen is out of reach" read without a native rebuild.
import { useTheme } from "../theme/ThemeContext";
export default function CityGateOverlay({
  children
}) {
  const {
    elevation
  } = useTheme();
  const styles = createStyles(elevation);
  return <View style={styles.overlay} pointerEvents="auto">
      <View style={styles.centerWrap}>{children}</View>
    </View>;
}
const createStyles = elevation => StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(10,10,10,0.82)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
    elevation: 100
  },
  centerWrap: {
    width: '100%',
    paddingHorizontal: spacing.lg
  }
});