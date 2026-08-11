import React from 'react';
import { Text, View, Image, ActivityIndicator, StatusBar, StyleSheet } from 'react-native';
import { colors, spacing } from '../theme/tokens';

// ── Brand splash / loading screen (SHARED BRANDING SPEC) ────────────────────
// Full-screen dark background, centered Dastaar logo (arc mark + wordmark),
// tiny muted tagline, and a small subtle loader near the bottom-center.
// Used for every "app is figuring out where to send you" loading state.
// Extracted out of App.js so App.js stays focused on app wiring/navigation
// logic rather than owning a StyleSheet.
export default function BrandSplash() {
  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={colors.surface.darkBg} />
      <View style={styles.centerBlock}>
        <Image
          source={require('../../assets/splash.png')}
          style={styles.logo}
          resizeMode="contain"
        />
        <Text style={styles.tagline}>Hunar ka kaam, Bharosay ka naam</Text>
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
  logo: { width: 200, height: 156 },
  tagline: { fontSize: 12, color: colors.text.muted, marginTop: spacing.sm + 2, letterSpacing: 0.3 },
  loaderWrap: { position: 'absolute', bottom: 64, alignItems: 'center' },
});
