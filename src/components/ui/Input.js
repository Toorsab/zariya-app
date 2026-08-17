import React, { useState } from 'react';
import { View, TextInput, StyleSheet } from 'react-native';
import Text from './Text';
import { spacing, radii, controlHeights } from '../../theme/tokens';

// Usage:
//   <Input label="Phone Number" value={phone} onChangeText={setPhone}
//          keyboardType="phone-pad" error={phoneError} />
//   <Input variant="dark" ... />   — for use directly on a dark screen
//                                    background (auth screens)
//
// Directly addresses a Phase-1 finding: LoginScreen/RegisterScreen only
// surface validation errors via Alert.alert popups, with zero inline
// field-level error state. This component makes inline errors the default
// so screens don't have to reach for Alert for simple validation.
import { useTheme } from "../../theme/ThemeContext";
const createVARIANTS = colors => ({
  light: {
    bg: colors.surface.card,
    border: colors.surface.border,
    text: colors.text.primary,
    placeholder: colors.text.muted,
    labelColor: 'primary',
    helperColor: 'secondary'
  },
  dark: {
    bg: 'rgba(255,255,255,0.06)',
    border: 'rgba(255,255,255,0.14)',
    text: colors.text.inverse,
    placeholder: 'rgba(255,255,255,0.38)',
    labelColor: 'inverse',
    helperColor: 'invertedSecondary'
  }
});
export default function Input({
  label,
  error,
  helperText,
  style,
  variant = 'light',
  ...textInputProps
}) {
  const {
    colors
  } = useTheme();
  const VARIANTS = createVARIANTS(colors);
  const styles = createStyles(colors);
  const [focused, setFocused] = useState(false);
  const v = VARIANTS[variant] || VARIANTS.light;
  return <View style={styles.wrap}>
      {label ? <Text variant="label" color={v.labelColor} style={styles.label}>{label}</Text> : null}
      <TextInput style={[styles.input, {
      backgroundColor: v.bg,
      borderColor: v.border,
      color: v.text
    }, focused && styles.inputFocused, error && styles.inputError, style]} placeholderTextColor={v.placeholder} onFocus={e => {
      setFocused(true);
      textInputProps.onFocus?.(e);
    }} onBlur={e => {
      setFocused(false);
      textInputProps.onBlur?.(e);
    }} {...textInputProps} />
      {error ? <Text variant="caption" color="primary" style={styles.errorText}>{error}</Text> : helperText ? <Text variant="caption" color={v.helperColor} style={styles.helperText}>{helperText}</Text> : null}
    </View>;
}
const createStyles = colors => StyleSheet.create({
  wrap: {
    marginBottom: spacing.lg
  },
  label: {
    marginBottom: spacing.xs
  },
  input: {
    borderWidth: 1.5,
    borderRadius: radii.md,
    height: controlHeights.md,
    // matches Button's md height so forms line up
    paddingHorizontal: spacing.lg,
    fontSize: 15
  },
  inputFocused: {
    borderColor: colors.brand.default
  },
  inputError: {
    borderColor: colors.semantic.danger
  },
  errorText: {
    color: colors.semantic.danger,
    marginTop: spacing.xs
  },
  helperText: {
    marginTop: spacing.xs
  }
});