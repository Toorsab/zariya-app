import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet } from 'react-native';
import Text from './Text';
import Icon from './Icon';
import { spacing, radii, motion } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
const createVARIANTS = colors => ({
  success: {
    bg: colors.semantic.success,
    icon: 'check-circle'
  },
  error: {
    bg: colors.semantic.danger,
    icon: 'alert-triangle'
  },
  info: {
    bg: colors.surface.dark,
    icon: 'info'
  }
});

// Presentational only — ToastProvider (context/ToastContext.js) owns the
// queue/timing logic and renders this. Kept deliberately simple: fade +
// slight slide on mount, fade out on unmount-trigger from the provider.
export default function Toast({
  message,
  variant = 'success',
  onHide
}) {
  const {
    colors,
    elevation
  } = useTheme();
  const VARIANTS = createVARIANTS(colors);
  const styles = createStyles(colors, elevation);
  const anim = useRef(new Animated.Value(0)).current;
  const v = VARIANTS[variant] || VARIANTS.info;
  useEffect(() => {
    Animated.timing(anim, {
      toValue: 1,
      duration: motion.base,
      useNativeDriver: true
    }).start();
    const timer = setTimeout(() => {
      Animated.timing(anim, {
        toValue: 0,
        duration: motion.fast,
        useNativeDriver: true
      }).start(() => onHide?.());
    }, 2400);
    return () => clearTimeout(timer);
  }, []);
  return <Animated.View pointerEvents="none" style={[styles.toast, {
    backgroundColor: v.bg
  }, {
    opacity: anim,
    transform: [{
      translateY: anim.interpolate({
        inputRange: [0, 1],
        outputRange: [-16, 0]
      })
    }]
  }]}>
      <Icon name={v.icon} size="sm" color="inverse" />
      <Text style={styles.message} numberOfLines={2}>{message}</Text>
    </Animated.View>;
}
const createStyles = (colors, elevation) => StyleSheet.create({
  toast: {
    position: 'absolute',
    top: 55,
    left: spacing.lg,
    right: spacing.lg,
    borderRadius: radii.lg,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 4
    },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 6,
    zIndex: 9999
  },
  icon: {
    fontSize: 16
  },
  message: {
    color: colors.text.inverse,
    fontSize: 13,
    fontWeight: '700',
    flex: 1
  }
});