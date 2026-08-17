import React, { useState } from 'react';
import { View, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import Text from '../ui/Text';
import Icon from '../ui/Icon';
import { spacing, radii, controlHeights } from '../../theme/tokens';

// Usage: <PasswordField label="Password" value={password} onChangeText={setPassword} />
//        <PasswordField variant="dark" ... />   — for use directly on a dark
//                                                  screen background (auth screens)
//
// Same visual language as ui/Input (focus + error border states) but with
// a built-in show/hide eye toggle — every screen that collects a password
// (Login/Register/CompleteProfile-style screens) previously duplicated this
// TextInput + TouchableOpacity eye-icon pairing by hand.
import { useTheme } from "../../theme/ThemeContext";
const createVARIANTS = colors => ({
  light: {
    wrapBg: colors.surface.card,
    border: colors.surface.border,
    text: colors.text.primary,
    placeholder: colors.text.muted,
    labelColor: 'primary',
    iconColor: 'muted',
    helperColor: 'secondary'
  },
  dark: {
    wrapBg: 'rgba(255,255,255,0.06)',
    border: 'rgba(255,255,255,0.14)',
    text: colors.text.inverse,
    placeholder: 'rgba(255,255,255,0.38)',
    labelColor: 'inverse',
    iconColor: 'invertedSecondary',
    helperColor: 'invertedSecondary'
  }
});
export default function PasswordField({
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
  const [showPass, setShowPass] = useState(false);
  const v = VARIANTS[variant] || VARIANTS.light;
  return <View style={styles.wrap}>
      {label ? <Text variant="label" color={v.labelColor} style={styles.label}>{label}</Text> : null}
      <View style={[styles.inputWrap, {
      backgroundColor: v.wrapBg,
      borderColor: v.border
    }, focused && {
      borderColor: colors.brand.default
    }, error && styles.inputWrapError]}>
        <TextInput style={[styles.input, {
        color: v.text
      }, style]} placeholderTextColor={v.placeholder} secureTextEntry={!showPass} onFocus={e => {
        setFocused(true);
        textInputProps.onFocus?.(e);
      }} onBlur={e => {
        setFocused(false);
        textInputProps.onBlur?.(e);
      }} {...textInputProps} />
        <TouchableOpacity style={styles.eyeBtn} onPress={() => setShowPass(val => !val)} hitSlop={{
        top: 8,
        bottom: 8,
        left: 8,
        right: 8
      }}>
          <Icon name={showPass ? 'eye-off' : 'eye'} size="sm" color={v.iconColor} />
        </TouchableOpacity>
      </View>
      {error ? <Text variant="caption" style={styles.errorText}>{error}</Text> : helperText ? <Text variant="caption" color={v.helperColor} style={styles.helperText}>{helperText}</Text> : null}
    </View>;
}
const createStyles = colors => StyleSheet.create({
  wrap: {
    marginBottom: spacing.lg
  },
  label: {
    marginBottom: spacing.xs
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: radii.md,
    height: controlHeights.md
  },
  inputWrapError: {
    borderColor: colors.semantic.danger
  },
  input: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    fontSize: 15
  },
  eyeBtn: {
    paddingHorizontal: spacing.lg
  },
  errorText: {
    color: colors.semantic.danger,
    marginTop: spacing.xs
  },
  helperText: {
    marginTop: spacing.xs
  }
});