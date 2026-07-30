import React from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import Text from './Text';
import { colors, spacing } from '../../theme/tokens';

// Usage: <LoadingState />
//        <LoadingState message="Bookings load ho rahi hain..." />
//        <LoadingState fullScreen={false} />  — inline (e.g. inside a list footer)
//
// Standardizes the "screen is fetching" state — previously every screen
// hand-rolled its own <ActivityIndicator style={{ marginTop: 30 }} /> with
// no message and inconsistent centering/color.
export default function LoadingState({ message, fullScreen = true, color = colors.brand.default }) {
  return (
    <View style={fullScreen ? styles.fullScreen : styles.inline}>
      <ActivityIndicator color={color} size="large" />
      {!!message && <Text variant="caption" color="secondary" style={styles.message}>{message}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  fullScreen: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface.background, padding: spacing.xxl },
  inline: { alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  message: { marginTop: spacing.md, textAlign: 'center' },
});
