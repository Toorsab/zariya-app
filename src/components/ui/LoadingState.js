import React from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import Text from './Text';
import { spacing } from '../../theme/tokens';

// Usage: <LoadingState />
//        <LoadingState message="Bookings load ho rahi hain..." />
//        <LoadingState fullScreen={false} />  — inline (e.g. inside a list footer)
//
// Standardizes the "screen is fetching" state — previously every screen
// hand-rolled its own <ActivityIndicator style={{ marginTop: 30 }} /> with
// no message and inconsistent centering/color.
import { useTheme } from "../../theme/ThemeContext";
export default function LoadingState({
  message,
  fullScreen = true,
  color
}) {
  const {
    colors
  } = useTheme();
  // BUG FIX: `color` used to default straight to `colors.brand.default` in
  // the parameter list, but that ran before the component body (and its
  // useTheme() call) even existed — colors was undefined there once colors
  // stopped being a static import. Resolve the default inside the body
  // instead, now that colors comes from the theme hook.
  const resolvedColor = color !== undefined ? color : colors.brand.default;
  const styles = createStyles(colors);
  return <View style={fullScreen ? styles.fullScreen : styles.inline}>
      <ActivityIndicator color={resolvedColor} size="large" />
      {!!message && <Text variant="caption" color="secondary" style={styles.message}>{message}</Text>}
    </View>;
}
const createStyles = colors => StyleSheet.create({
  fullScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface.background,
    padding: spacing.xxl
  },
  inline: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl
  },
  message: {
    marginTop: spacing.md,
    textAlign: 'center'
  }
});