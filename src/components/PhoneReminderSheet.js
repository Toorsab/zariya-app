import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, TouchableOpacity, Animated, Easing } from 'react-native';
import { Text } from './ui';
import { colors, spacing, radii } from '../theme/tokens';

// PhoneReminderSheet — slide-up nudge shown when profile.phone is missing
// (always true right after a Google/Facebook/Email-OTP signup, since those
// flows never collect a phone number — see completeOAuthProfile() in
// ProfileProvider.tsx).
//
// NON-BLOCKING BY DESIGN: this renders as a small floating card pinned to
// the bottom of the screen, NOT a modal. There is no dark backdrop and
// nothing intercepts touches outside the card itself — `pointerEvents=
// "box-none"` on the outer wrapper means every tap that lands outside the
// card passes straight through to whatever is underneath (map, bottom
// sheet, list, etc.). The screen keeps working exactly as if this weren't
// here; the card is purely an overlay, not a gate.
//
// Mount this as a SIBLING at the root of the screen (outside any
// ScrollView/ BottomSheet content), so it floats above everything rather
// than scrolling away or getting clipped.
export default function PhoneReminderSheet({ visible, onPress, onDismiss, bottomOffset = 16 }) {
  const translateY = useRef(new Animated.Value(120)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: 0,
          duration: 320,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 320,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: 120,
          duration: 220,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible]);

  // Keep mounted through the exit animation so it doesn't just vanish —
  // but skip touches entirely once fully hidden.
  return (
    <View
      style={[styles.wrap, { bottom: bottomOffset }]}
      pointerEvents="box-none"
    >
      <Animated.View
        style={[
          styles.card,
          { transform: [{ translateY }], opacity },
        ]}
        pointerEvents={visible ? 'auto' : 'none'}
      >
        <TouchableOpacity style={styles.body} onPress={onPress} activeOpacity={0.85}>
          <Text style={styles.icon}>📱</Text>
          <View style={{ flex: 1 }}>
            <Text variant="label" style={styles.title}>Phone Number Add Karein</Text>
            <Text variant="caption" color="secondary" style={styles.subtitle}>
              Contact aur support ke liye — optional hai, kabhi bhi kar sakte hain.
            </Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.closeBtn}
          onPress={onDismiss}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Text style={styles.closeText}>✕</Text>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Positioned absolutely, only spans the bottom strip of the screen — the
  // rest of the screen (map, list, everything above the card) is untouched
  // by this overlay and stays fully interactive.
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 50,
    elevation: 30,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '92%',
    backgroundColor: colors.surface.card,
    borderRadius: radii.lg,
    paddingVertical: 14,
    paddingLeft: 14,
    paddingRight: 8,
    borderWidth: 1,
    borderColor: colors.surface.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 14,
    elevation: 12,
  },
  body: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  icon: { fontSize: 22 },
  title: { marginBottom: 2 },
  subtitle: { lineHeight: 17 },
  chevron: { fontSize: 22, color: colors.text.muted, marginLeft: 4 },
  closeBtn: { paddingHorizontal: 10, paddingVertical: 4, marginLeft: 4 },
  closeText: { fontSize: 15, color: colors.text.muted, fontWeight: '700' },
});
