import React from 'react';
import { TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import Text from './Text';
import { spacing, radii, controlHeights } from '../../theme/tokens';

// Usage:
//   <Button onPress={handleAccept}>Accept Karein</Button>
//   <Button variant="danger" onPress={handleReject}>Inkaar Karein</Button>
//   <Button variant="ghost" onPress={handleCancel}>Cancel</Button>
//   <Button loading disabled={loading} onPress={submit}>Submit</Button>
//
// Replaces the pattern seen in every screen this session (WorkerHomeScreen's
// actionBtn/rejectBtn/chatBtn, LoginScreen's submit button, RegisterScreen's
// submit button, etc.) — each currently hand-rolls its own
// TouchableOpacity + StyleSheet combination with slightly different padding,
// radius, and color values every time.
import { useTheme } from "../../theme/ThemeContext";
const createVARIANTS = colors => ({
  primary: {
    bg: colors.brand.default,
    border: colors.brand.default,
    text: colors.text.inverse
  },
  secondary: {
    bg: colors.surface.cardAlt,
    border: colors.surface.border,
    text: colors.text.primary
  },
  danger: {
    bg: colors.semantic.dangerLight,
    border: colors.semantic.danger,
    text: colors.semantic.danger
  },
  success: {
    bg: colors.semantic.successLight,
    border: colors.semantic.success,
    text: colors.semantic.success
  },
  successSolid: {
    bg: colors.semantic.success,
    border: colors.semantic.success,
    text: colors.text.inverse
  },
  ghost: {
    bg: 'transparent',
    border: 'transparent',
    text: colors.text.secondary
  }
});

// Heights pinned to the controlHeights scale — audit found button heights
// ranging 42-56px across screens with no consistent relationship to input
// heights on the same form.
const SIZES = {
  sm: {
    height: controlHeights.sm,
    paddingHorizontal: spacing.lg,
    fontSize: 13
  },
  md: {
    height: controlHeights.md,
    paddingHorizontal: spacing.xl,
    fontSize: 15
  },
  lg: {
    height: controlHeights.lg,
    paddingHorizontal: spacing.xxl,
    fontSize: 16
  }
};
export default function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  fullWidth = true,
  onPress,
  children,
  style
}) {
  const {
    colors
  } = useTheme();
  const VARIANTS = createVARIANTS(colors);
  const v = VARIANTS[variant] || VARIANTS.primary;
  const s = SIZES[size] || SIZES.md;
  const isDisabled = disabled || loading;
  return <TouchableOpacity activeOpacity={0.75} disabled={isDisabled} onPress={onPress} style={[styles.base, {
    backgroundColor: v.bg,
    borderColor: v.border,
    height: s.height,
    paddingHorizontal: s.paddingHorizontal,
    opacity: isDisabled ? 0.5 : 1,
    width: fullWidth ? '100%' : undefined
  }, style]}>
      {loading ? <ActivityIndicator color={v.text} size="small" /> : <Text style={{
      color: v.text,
      fontSize: s.fontSize,
      fontWeight: '700'
    }}>
          {children}
        </Text>}
    </TouchableOpacity>;
}
const styles = StyleSheet.create({
  base: {
    borderRadius: radii.md,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center'
  }
});