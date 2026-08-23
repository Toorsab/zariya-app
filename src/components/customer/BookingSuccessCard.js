import React, { useEffect, useRef } from 'react';
import { View, TouchableOpacity, Animated, StyleSheet } from 'react-native';
import { Text, Icon } from '../ui';
import { spacing, radii, motion } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
const TIMELINE_STEPS = [{
  label: 'Request Sent',
  done: true,
  icon: 'check'
}, {
  label: 'Worker Accepts',
  done: false,
  icon: 'clock'
}, {
  label: 'Worker On the Way',
  done: false,
  icon: 'navigation'
}, {
  label: 'Job Complete',
  done: false,
  icon: 'flag'
}];
export default function BookingSuccessCard({
  worker,
  combinedName,
  totalPrice,
  address,
  accent,
  onViewBookings,
  onGoHome
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  // POLISH: subtle fade + scale entrance for the success moment — purely
  // presentational, no effect on the booking logic that already ran before
  // this component mounts (BookingScreen only renders this after the
  // insert succeeds).
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(anim, {
      toValue: 1,
      duration: motion.slow,
      useNativeDriver: true
    }).start();
  }, []);
  return <View style={styles.container}>
      <Animated.View style={{
      opacity: anim,
      transform: [{
        scale: anim.interpolate({
          inputRange: [0, 1],
          outputRange: [0.95, 1]
        })
      }]
    }}>
      <View style={styles.card}>
        <View style={styles.successIconWrap}>
          <Icon name="check" size="xl" color="inverse" />
        </View>
        <Text style={styles.title}>Booking Confirmed!</Text>
        <Text style={styles.desc}>
          {worker ? `Your request has been sent to ${worker.name}.\nThey will confirm shortly.` : 'Your request has been sent to the nearest available workers.\nSomeone will confirm shortly.'}
        </Text>
        <View style={styles.info}>
          <View style={styles.row}>
            <Text style={styles.label}>Worker</Text>
            <Text style={styles.value}>{worker?.name || 'Matching...'}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Services</Text>
            <Text style={styles.value}>{combinedName}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Price</Text>
            <Text style={[styles.value, styles.priceValue]}>Rs. {totalPrice}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Timing</Text>
            <Text style={styles.value}>Now — Worker On the Way</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Address</Text>
            <Text style={styles.value}>{address}</Text>
          </View>
        </View>
        <View style={styles.timeline}>
          <Text style={styles.timelineTitle}>Booking Status</Text>
          {TIMELINE_STEPS.map((s, i) => <View key={i} style={styles.timelineRow}>
              <Icon name={s.icon} size="sm" color={s.done ? colors.semantic.success : 'muted'} style={styles.timelineIcon} />
              <Text style={[styles.timelineLabel, s.done && styles.timelineLabelDone]}>{s.label}</Text>
              {s.done && <View style={styles.doneDot} />}
            </View>)}
        </View>
        <TouchableOpacity style={[styles.doneBtn, {
          backgroundColor: accent
        }]} onPress={onViewBookings}>
          <Text style={styles.doneBtnText}>View in Bookings</Text>
          <Icon name="arrow-right" size="sm" color="inverse" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.homeBtn} onPress={onGoHome}>
          <Text style={styles.homeBtnText}>Go to Home</Text>
        </TouchableOpacity>
      </View>
      </Animated.View>
    </View>;
}
// THEME FIX (#Issueii): full-screen backdrop was pinned to the always-dark
// surface.dark token — now follows the active theme.
const createStyles = colors => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface.background,
    justifyContent: 'center',
    padding: spacing.xl
  },
  card: {
    backgroundColor: colors.surface.card,
    borderRadius: radii.xl + 4,
    padding: spacing.xxl
  },
  successIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.semantic.success,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: spacing.md
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.text.primary,
    textAlign: 'center',
    marginBottom: spacing.sm + 2
  },
  desc: {
    fontSize: 14,
    color: colors.text.secondary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: spacing.xl
  },
  info: {
    backgroundColor: colors.surface.background,
    borderRadius: radii.lg,
    overflow: 'hidden',
    marginBottom: spacing.lg
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: spacing.md
  },
  label: {
    fontSize: 12,
    color: colors.text.secondary
  },
  value: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.text.primary,
    textAlign: 'right',
    flex: 1,
    marginLeft: spacing.sm
  },
  priceValue: {
    color: colors.semantic.success,
    fontWeight: '800'
  },
  divider: {
    height: 1,
    backgroundColor: colors.surface.cardAlt,
    marginHorizontal: spacing.md
  },
  timeline: {
    backgroundColor: colors.surface.background,
    borderRadius: radii.lg,
    padding: spacing.md,
    marginBottom: spacing.lg
  },
  timelineTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.text.secondary,
    textTransform: 'uppercase',
    marginBottom: spacing.md - 2
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md - 2,
    marginBottom: spacing.sm
  },
  timelineIcon: {
    width: 24
  },
  timelineLabel: {
    fontSize: 13,
    color: colors.text.secondary,
    flex: 1
  },
  timelineLabelDone: {
    color: colors.semantic.success,
    fontWeight: '700'
  },
  doneDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.semantic.success
  },
  doneBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: radii.lg,
    padding: 15,
    marginBottom: spacing.md - 2
  },
  doneBtnText: {
    color: colors.text.inverse,
    fontWeight: '700',
    fontSize: 15
  },
  homeBtn: {
    padding: spacing.md,
    alignItems: 'center'
  },
  homeBtnText: {
    color: colors.text.secondary,
    fontSize: 14
  }
});