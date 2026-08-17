import React from 'react';
import { Text, View, Image, ActivityIndicator, StatusBar, StyleSheet } from 'react-native';
import { spacing } from '../theme/tokens';

// ── Brand splash / loading screen (SHARED BRANDING SPEC) ────────────────────
// Full-screen dark background, centered Warkin wordmark, and a small
// subtle loader near the bottom-center.
// Used for every "app is figuring out where to send you" loading state.
// Extracted out of App.js so App.js stays focused on app wiring/navigation
// logic rather than owning a StyleSheet.
//
// NOTE: uses warkin-wordmark.png directly (not assets/splash.png) — that
// asset is a square, padded canvas built for the *native* OS-level splash
// screen (app.config.js `splash.image` / expo-splash-screen), which needs
// its own centering regardless of device aspect ratio. This in-JS loading
// screen already centers itself, so it renders the wordmark straight up
// at its natural aspect ratio instead of shrinking it inside that padding
// a second time.
import { useTheme } from "../theme/ThemeContext";
export default function BrandSplash() {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  return <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={colors.surface.darkBg} />
      <View style={styles.centerBlock}>
        <Image source={require('../../assets/warkin-wordmark.png')} style={styles.logo} resizeMode="contain" />
      </View>
      <View style={styles.loaderWrap}>
        <ActivityIndicator color={colors.brand.default} size="small" />
      </View>
    </View>;
}
const createStyles = colors => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface.darkBg,
    alignItems: 'center',
    justifyContent: 'center'
  },
  centerBlock: {
    alignItems: 'center'
  },
  logo: {
    width: 260,
    height: 121
  },
  loaderWrap: {
    position: 'absolute',
    bottom: 64,
    alignItems: 'center'
  }
});