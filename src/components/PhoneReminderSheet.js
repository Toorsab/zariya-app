import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, TouchableOpacity, Animated, Easing } from 'react-native';
import ReanimatedAnimated, { useAnimatedStyle } from 'react-native-reanimated';
import { Text, Icon } from './ui';
import { spacing, radii, motion } from '../theme/tokens';

// PhoneReminderSheet — slide-up nudge shown when profile.phone is missing
// (always true right after a Google/Email-OTP signup, since those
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
//
// Positioning: pass EITHER a static `bottomOffset` (number, default 16 —
// fine for screens with no draggable bottom sheet, e.g. WorkerHomeScreen)
// OR an `animatedBottomOffset` (a reanimated SharedValue<number>, for
// screens like CustomerHomeScreen where a @gorhom/bottom-sheet moves
// between snap points — a static number would go stale the instant the
// user drags the sheet, since gorhom animates it without re-rendering the
// screen). When animatedBottomOffset is given it takes priority.
import { useTheme } from "../theme/ThemeContext";
export default function PhoneReminderSheet({
  visible,
  onPress,
  onDismiss,
  bottomOffset = 16,
  animatedBottomOffset
}) {
  const {
    colors,
    elevation
  } = useTheme();
  const styles = createStyles(colors, elevation);
  const translateY = useRef(new Animated.Value(120)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (visible) {
      Animated.parallel([Animated.timing(translateY, {
        toValue: 0,
        duration: motion.slow,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true
      }), Animated.timing(opacity, {
        toValue: 1,
        duration: motion.slow,
        useNativeDriver: true
      })]).start();
    } else {
      Animated.parallel([Animated.timing(translateY, {
        toValue: 120,
        duration: motion.base,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true
      }), Animated.timing(opacity, {
        toValue: 0,
        duration: motion.base,
        useNativeDriver: true
      })]).start();
    }
  }, [visible]);

  // Reanimated drives `bottom` every frame from the sheet's live position
  // when animatedBottomOffset is provided. When it's not, this worklet
  // just reads nothing reactive and returns {}, and the static bottomOffset
  // below applies instead — both are safe to include in the style array.
  const animatedWrapStyle = useAnimatedStyle(() => {
    if (!animatedBottomOffset) return {};
    return {
      bottom: animatedBottomOffset.value
    };
  });

  // Keep mounted through the exit animation so it doesn't just vanish —
  // but skip touches entirely once fully hidden.
  return <ReanimatedAnimated.View style={[styles.wrap, animatedBottomOffset ? animatedWrapStyle : {
    bottom: bottomOffset
  }]} pointerEvents="box-none">
      <Animated.View style={[styles.card, {
      transform: [{
        translateY
      }],
      opacity
    }]} pointerEvents={visible ? 'auto' : 'none'}>
        <TouchableOpacity style={styles.body} onPress={onPress} activeOpacity={0.85}>
          <Icon name="phone" size="md" color="default" />
          <View style={{
          flex: 1
        }}>
            <Text variant="label" style={styles.title}>Add Phone Number</Text>
            <Text variant="caption" color="secondary" style={styles.subtitle}>
              For contact and support — optional, you can do this anytime.
            </Text>
          </View>
          <Icon name="chevron-right" size="sm" color="muted" />
        </TouchableOpacity>

        <TouchableOpacity style={styles.closeBtn} onPress={onDismiss} hitSlop={{
        top: 10,
        bottom: 10,
        left: 10,
        right: 10
      }}>
          <Icon name="x" size="sm" color="muted" />
        </TouchableOpacity>
      </Animated.View>
    </ReanimatedAnimated.View>;
}
const createStyles = (colors, elevation) => StyleSheet.create({
  // Positioned absolutely, only spans the bottom strip of the screen — the
  // rest of the screen (map, list, everything above the card) is untouched
  // by this overlay and stays fully interactive.
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 50,
    elevation: 30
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
    shadowOffset: {
      width: 0,
      height: 6
    },
    shadowOpacity: 0.15,
    shadowRadius: 14,
    elevation: 12
  },
  body: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md
  },
  title: {
    marginBottom: 2
  },
  subtitle: {
    lineHeight: 17
  },
  closeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginLeft: 4
  }
});