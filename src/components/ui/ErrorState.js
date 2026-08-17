import React from 'react';
import { View, StyleSheet } from 'react-native';
import Text from './Text';
import Button from './Button';
import Icon from './Icon';
import { spacing, radii } from '../../theme/tokens';

// Usage: <ErrorState onRetry={fetchBookings} />
//        <ErrorState message="Bookings load nahi ho saki" onRetry={fetchBookings} />
//        <ErrorState fullScreen={false} onRetry={...} />  — inline, e.g. below a
//                                                            partially-loaded list
//
// Standardizes the "fetch failed" state. Previously most screens either
// silently failed (blank screen) or popped Alert.alert(error.message) —
// this is the shared inline replacement: a message + a Retry button that
// re-runs the same fetch the screen already had, nothing more.
import { useTheme } from "../../theme/ThemeContext";
export default function ErrorState({
  message = 'Something went wrong',
  icon = 'alert-triangle',
  onRetry,
  fullScreen = true
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  return <View style={fullScreen ? styles.fullScreen : styles.inline}>
      <Icon name={icon} size="lg" color="danger" style={styles.icon} />
      <Text variant="body" color="secondary" style={styles.message}>{message}</Text>
      {!!onRetry && <Button variant="secondary" fullWidth={false} size="sm" onPress={onRetry} style={styles.retryBtn}>
          Try Again
        </Button>}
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
    padding: spacing.xl,
    backgroundColor: colors.surface.card,
    borderRadius: radii.lg,
    marginVertical: spacing.md
  },
  icon: {
    marginBottom: spacing.sm
  },
  message: {
    textAlign: 'center',
    marginBottom: spacing.lg
  },
  retryBtn: {
    paddingHorizontal: spacing.xl
  }
});