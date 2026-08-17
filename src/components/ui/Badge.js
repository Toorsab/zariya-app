import React from 'react';
import { View, StyleSheet } from 'react-native';
import Text from './Text';
import { spacing, radii } from '../../theme/tokens';

// Usage: <Badge variant="scheduled">SCHEDULED</Badge>
//        <Badge variant="new">NEW</Badge>
//        <Badge variant="success">COMPLETED</Badge>
//
// This directly generalizes the pattern just built this session in
// WorkerHomeScreen.js (newBadge / scheduledBadge / scheduledBadgeText) —
// that was a good instinct (status badge with a tint background) but was
// a one-off pair of styles. This makes it a reusable variant set so the
// next status badge anywhere in the app (RatingScreen, CustomerBookingsScreen,
// dispute status, etc.) doesn't reinvent the same pattern again.
import { useTheme } from "../../theme/ThemeContext";
const createVARIANTS = colors => ({
  new: {
    bg: colors.brand.light,
    text: colors.brand.dark
  },
  success: {
    bg: colors.semantic.successLight,
    text: colors.semantic.success
  },
  danger: {
    bg: colors.semantic.dangerLight,
    text: colors.semantic.danger
  },
  warning: {
    bg: colors.semantic.warningLight,
    text: colors.semantic.warning
  },
  info: {
    bg: colors.semantic.infoLight,
    text: colors.semantic.info
  },
  scheduled: {
    bg: colors.semantic.scheduledLight,
    text: colors.semantic.scheduled
  }
});
export default function Badge({
  variant = 'new',
  children,
  style
}) {
  const {
    colors
  } = useTheme();
  const VARIANTS = createVARIANTS(colors);
  const v = VARIANTS[variant] || VARIANTS.new;
  return <View style={[styles.base, {
    backgroundColor: v.bg
  }, style]}>
      <Text variant="caption" style={{
      color: v.text,
      fontWeight: '800'
    }}>
        {children}
      </Text>
    </View>;
}
const styles = StyleSheet.create({
  base: {
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    alignSelf: 'flex-start'
  }
});