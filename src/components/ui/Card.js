import React from 'react';
import { View, StyleSheet } from 'react-native';
import { spacing, radii } from '../../theme/tokens';

// Usage: <Card><Text>...</Text></Card>
//        <Card variant="flat">...</Card>   — no shadow, for nested cards
//        <Card variant="dark">...</Card>   — elevated surface, for cards on
//                                             profile/settings-style screens
//
// Replaces the "jobCard"/"card"-style StyleSheet blocks currently
// duplicated per screen (WorkerHomeScreen's styles.jobCard,
// WorkerPublicProfileScreen's equivalent, etc.) with one consistent
// elevation/radius/padding treatment.
//
// THEME FIX (#Issueii): "dark" used to be pinned to the same near-black
// hex in both palettes (an "always dark" surface) — so switching to Light
// mode left every one of these cards pitch black, which was the single
// biggest reason the app didn't visibly re-theme. It now resolves through
// `colors.surface.card`/`cardAlt` like every other themed surface: a real
// light card in Light mode, a moderate (not pure-black) card in Dark mode.
import { useTheme } from "../../theme/ThemeContext";
export default function Card({
  variant = 'elevated',
  style,
  children
}) {
  const {
    colors,
    elevation
  } = useTheme();
  const styles = createStyles(colors, elevation);
  return <View style={[styles.base, variant === 'elevated' ? styles.elevated : variant === 'dark' ? styles.dark : styles.flat, style]}>
      {children}
    </View>;
}
const createStyles = (colors, elevation) => StyleSheet.create({
  base: {
    backgroundColor: colors.surface.card,
    borderRadius: radii.lg,
    padding: spacing.lg
  },
  flat: elevation.flat,
  dark: {
    backgroundColor: colors.surface.card,
    borderWidth: 1,
    borderColor: colors.surface.border,
    ...elevation.raised
  },
  elevated: elevation.raised
});