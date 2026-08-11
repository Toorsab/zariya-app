import React from 'react';
import { Text, View, ActivityIndicator, StatusBar, StyleSheet } from 'react-native';
import { colors, spacing } from '../theme/tokens';

// ── Brand splash / loading screen (SHARED BRANDING SPEC) ────────────────────
// Full-screen dark background, centered wordmark + amber "live-wire node"
// dot, tiny muted tagline, and a small subtle loader near the bottom-center.
// Used for every "app is figuring out where to send you" loading state.
// Extracted out of App.js so App.js stays focused on app wiring/navigation
// logic rather than owning a StyleSheet.
export default function BrandSplash() {
  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={colors.surface.darkBg} />
      <View style={styles.centerBlock}>
        <View style={styles.wordmarkRow}>
          <Text style={styles.wordmark}>Zariya</Text>
          <View style={styles.node} />
        </View>
        <Text style={styles.tagline}>Home services, one tap away</Text>
      </View>
      <View style={styles.loaderWrap}>
        <ActivityIndicator color={colors.brand.default} size="small" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface.darkBg, alignItems: 'center', justifyContent: 'center' },
  centerBlock: { alignItems: 'center' },
  wordmarkRow: { flexDirection: 'row', alignItems: 'flex-start' },
  wordmark: { fontSize: 34, fontWeight: '800', color: colors.text.inverse, letterSpacing: -0.5 },
  node: {
    width: 8, height: 8, borderRadius: 4, backgroundColor: colors.brand.default,
    marginLeft: 5, marginTop: 6,
    shadowColor: colors.brand.default, shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.7, shadowRadius: 8, elevation: 6,
  },
  tagline: { fontSize: 12, color: colors.text.muted, marginTop: spacing.sm + 2, letterSpacing: 0.3 },
  loaderWrap: { position: 'absolute', bottom: 64, alignItems: 'center' },
});
