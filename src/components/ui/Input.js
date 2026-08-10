import React, { useState } from 'react';
import { View, TextInput, StyleSheet } from 'react-native';
import Text from './Text';
import { colors, spacing, radii, controlHeights } from '../../theme/tokens';

// Usage:
//   <Input label="Phone Number" value={phone} onChangeText={setPhone}
//          keyboardType="phone-pad" error={phoneError} />
//
// Directly addresses a Phase-1 finding: LoginScreen/RegisterScreen only
// surface validation errors via Alert.alert popups, with zero inline
// field-level error state. This component makes inline errors the default
// so screens don't have to reach for Alert for simple validation.
export default function Input({
  label,
  error,
  helperText,
  style,
  ...textInputProps
}) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.wrap}>
      {label ? <Text variant="label" style={styles.label}>{label}</Text> : null}
      <TextInput
        style={[
          styles.input,
          focused && styles.inputFocused,
          error && styles.inputError,
          style,
        ]}
        placeholderTextColor={colors.text.muted}
        onFocus={(e) => { setFocused(true); textInputProps.onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); textInputProps.onBlur?.(e); }}
        {...textInputProps}
      />
      {error ? (
        <Text variant="caption" color="primary" style={styles.errorText}>{error}</Text>
      ) : helperText ? (
        <Text variant="caption" color="secondary" style={styles.helperText}>{helperText}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: spacing.lg },
  label: { marginBottom: spacing.xs },
  input: {
    borderWidth: 1.5,
    borderColor: colors.surface.border,
    borderRadius: radii.md,
    height: controlHeights.md, // matches Button's md height so forms line up
    paddingHorizontal: spacing.lg,
    fontSize: 15,
    color: colors.text.primary,
    backgroundColor: colors.surface.card,
  },
  inputFocused: { borderColor: colors.brand.default },
  inputError: { borderColor: colors.semantic.danger },
  errorText: { color: colors.semantic.danger, marginTop: spacing.xs },
  helperText: { marginTop: spacing.xs },
});
