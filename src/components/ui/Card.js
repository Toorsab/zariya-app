import React from 'react';
import { View, StyleSheet } from 'react-native';
import { colors, spacing, radii, elevation } from '../../theme/tokens';

// Usage: <Card><Text>...</Text></Card>
//        <Card variant="flat">...</Card>   — no shadow, for nested cards
//        <Card variant="dark">...</Card>   — dark-surface card, for the
//                                             intentionally-dark profile
//                                             screens (WorkerProfileScreen)
//
// Replaces the "jobCard"/"card"-style StyleSheet blocks currently
// duplicated per screen (WorkerHomeScreen's styles.jobCard,
// WorkerPublicProfileScreen's equivalent, etc.) with one consistent
// elevation/radius/padding treatment.
export default function Card({ variant = 'elevated', style, children }) {
  return (
    <View
      style={[
        styles.base,
        variant === 'elevated' ? styles.elevated : variant === 'dark' ? styles.dark : styles.flat,
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    backgroundColor: colors.surface.card,
    borderRadius: radii.lg,
    padding: spacing.lg,
  },
  flat: elevation.flat,
  dark: {
    backgroundColor: colors.surface.darkCard,
    borderWidth: 1,
    borderColor: colors.surface.darkAlt,
    ...elevation.raised,
  },
  elevated: elevation.raised,
});
