import React from 'react';
import { View, StyleSheet } from 'react-native';
import { spacing } from '../../theme/tokens';

// Usage: <Divider />
//        <Divider inset />          — indented to align with list text, not icons
//        <Divider spacing="lg" />   — vertical breathing room instead of a full section
//
// Part of the "not everything is a card" principle from the audit: plain
// hairline dividers between list rows read as more native/premium than
// wrapping every row in its own bordered card.
import { useTheme } from "../../theme/ThemeContext";
export default function Divider({
  inset = false,
  spacing: gap,
  style
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  return <View style={[styles.base, inset && styles.inset, gap ? {
    marginVertical: spacing[gap]
  } : null, style]} />;
}
const createStyles = colors => StyleSheet.create({
  base: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.surface.border
  },
  inset: {
    marginLeft: spacing.xxl + spacing.md // aligns with text next to a 44px icon/avatar
  }
});