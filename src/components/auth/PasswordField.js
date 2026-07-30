import React, { useState } from 'react';
import { View, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import Text from '../ui/Text';
import { colors, spacing, radii } from '../../theme/tokens';

// Usage: <PasswordField label="Password" value={password} onChangeText={setPassword} />
//
// Same visual language as ui/Input (focus + error border states) but with
// a built-in show/hide eye toggle — every screen that collects a password
// (Login/Register/CompleteProfile-style screens) previously duplicated this
// TextInput + TouchableOpacity eye-icon pairing by hand.
export default function PasswordField({ label, error, helperText, style, ...textInputProps }) {
  const [focused, setFocused] = useState(false);
  const [showPass, setShowPass] = useState(false);

  return (
    <View style={styles.wrap}>
      {label ? <Text variant="label" style={styles.label}>{label}</Text> : null}
      <View
        style={[
          styles.inputWrap,
          focused && styles.inputWrapFocused,
          error && styles.inputWrapError,
        ]}
      >
        <TextInput
          style={[styles.input, style]}
          placeholderTextColor={colors.text.muted}
          secureTextEntry={!showPass}
          onFocus={(e) => { setFocused(true); textInputProps.onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); textInputProps.onBlur?.(e); }}
          {...textInputProps}
        />
        <TouchableOpacity style={styles.eyeBtn} onPress={() => setShowPass(v => !v)}>
          <Text style={styles.eyeIcon}>{showPass ? '🙈' : '👁️'}</Text>
        </TouchableOpacity>
      </View>
      {error ? (
        <Text variant="caption" style={styles.errorText}>{error}</Text>
      ) : helperText ? (
        <Text variant="caption" color="secondary" style={styles.helperText}>{helperText}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: spacing.lg },
  label: { marginBottom: spacing.xs },
  inputWrap: {
    flexDirection: 'row', alignItems: 'center',
    borderWidth: 1.5, borderColor: colors.surface.border, borderRadius: radii.md,
    backgroundColor: colors.surface.card,
  },
  inputWrapFocused: { borderColor: colors.brand.default },
  inputWrapError: { borderColor: colors.semantic.danger },
  input: {
    flex: 1, paddingVertical: spacing.md, paddingHorizontal: spacing.lg,
    fontSize: 15, color: colors.text.primary,
  },
  eyeBtn: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  eyeIcon: { fontSize: 18 },
  errorText: { color: colors.semantic.danger, marginTop: spacing.xs },
  helperText: { marginTop: spacing.xs },
});
