import React from 'react';
import { Text as RNText } from 'react-native';
import { typography } from '../../theme/tokens';

// Usage: <Text variant="h2">Booking Confirm</Text>
//        <Text variant="caption" color="secondary">10:48 AM</Text>
//
// Replaces the pattern (found in every screen) of a raw <Text style={{fontSize:16,...}}>
// with no relationship to any other screen's text sizing.
import { useTheme } from "../../theme/ThemeContext";
export default function Text({
  variant = 'body',
  color = 'primary',
  style,
  children,
  ...rest
}) {
  const {
    colors
  } = useTheme();
  const variantStyle = typography[variant] || typography.body;
  const colorValue = colors.text[color] || colors.text.primary;
  return <RNText style={[variantStyle, {
    color: colorValue
  }, style]} {...rest}>
      {children}
    </RNText>;
}