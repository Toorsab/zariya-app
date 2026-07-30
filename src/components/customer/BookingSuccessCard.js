import React, { useEffect, useRef } from 'react';
import { View, TouchableOpacity, Animated, StyleSheet } from 'react-native';
import { Text } from '../ui';
import { colors, spacing, radii } from '../../theme/tokens';

const TIMELINE_STEPS = [
  { label: 'Request Bheji', done: true, icon: '✅' },
  { label: 'Worker Accept Kare', done: false, icon: '⏳' },
  { label: 'Worker Aa Raha Hai', done: false, icon: '🚗' },
  { label: 'Kaam Mukammal', done: false, icon: '🎯' },
];

export default function BookingSuccessCard({
  worker,
  combinedName,
  totalPrice,
  isInstantFlow,
  selectedDate,
  selectedSlot,
  address,
  accent,
  formatScheduledDate,
  timeSlotLabel,
  onViewBookings,
  onGoHome,
}) {
  // POLISH: subtle fade + scale entrance for the success moment — purely
  // presentational, no effect on the booking logic that already ran before
  // this component mounts (BookingScreen only renders this after the
  // insert succeeds).
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(anim, { toValue: 1, duration: 320, useNativeDriver: true }).start();
  }, []);

  return (
    <View style={styles.container}>
      <Animated.View
        style={{
          opacity: anim,
          transform: [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1] }) }],
        }}
      >
      <View style={styles.card}>
        <Text style={styles.emoji}>🎉</Text>
        <Text style={styles.title}>Booking Ho Gayi!</Text>
        <Text style={styles.desc}>
          {worker
            ? `${worker.name} ko aapki request bhej di gayi hai.\nWoh jald hi confirm karenge.`
            : 'Aapki request qareeb tareen available workers ko bheji ja rahi hai.\nJald hi koi confirm karega.'}
        </Text>
        <View style={styles.info}>
          <View style={styles.row}>
            <Text style={styles.label}>Worker</Text>
            <Text style={styles.value}>{worker?.name || 'Match ho raha hai...'}</Text>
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
          {!isInstantFlow && selectedDate && selectedSlot && (
            <View style={styles.row}>
              <Text style={styles.label}>Date & Time</Text>
              <Text style={styles.value}>
                {formatScheduledDate(selectedDate)} · {timeSlotLabel(selectedSlot)}
              </Text>
            </View>
          )}
          {isInstantFlow && (
            <View style={styles.row}>
              <Text style={styles.label}>Timing</Text>
              <Text style={styles.value}>🚀 Abhi — Worker Aa Raha Hai</Text>
            </View>
          )}
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Address</Text>
            <Text style={styles.value}>{address}</Text>
          </View>
        </View>
        <View style={styles.timeline}>
          <Text style={styles.timelineTitle}>Booking Status</Text>
          {TIMELINE_STEPS.map((s, i) => (
            <View key={i} style={styles.timelineRow}>
              <Text style={styles.timelineIcon}>{s.icon}</Text>
              <Text style={[styles.timelineLabel, s.done && styles.timelineLabelDone]}>{s.label}</Text>
              {s.done && <View style={styles.doneDot} />}
            </View>
          ))}
        </View>
        <TouchableOpacity style={[styles.doneBtn, { backgroundColor: accent }]} onPress={onViewBookings}>
          <Text style={styles.doneBtnText}>Bookings Mein Dekho →</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.homeBtn} onPress={onGoHome}>
          <Text style={styles.homeBtnText}>Home Par Jao</Text>
        </TouchableOpacity>
      </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface.dark, justifyContent: 'center', padding: spacing.xl },
  card: { backgroundColor: colors.surface.card, borderRadius: radii.xl + 4, padding: spacing.xxl },
  emoji: { fontSize: 52, textAlign: 'center', marginBottom: spacing.md },
  title: { fontSize: 24, fontWeight: '800', color: colors.text.primary, textAlign: 'center', marginBottom: spacing.sm + 2 },
  desc: { fontSize: 14, color: colors.text.secondary, textAlign: 'center', lineHeight: 22, marginBottom: spacing.xl },
  info: { backgroundColor: colors.surface.background, borderRadius: radii.lg, overflow: 'hidden', marginBottom: spacing.lg },
  row: { flexDirection: 'row', justifyContent: 'space-between', padding: spacing.md },
  label: { fontSize: 12, color: colors.text.secondary },
  value: { fontSize: 12, fontWeight: '700', color: colors.text.primary, textAlign: 'right', flex: 1, marginLeft: spacing.sm },
  priceValue: { color: colors.semantic.success, fontWeight: '800' },
  divider: { height: 1, backgroundColor: colors.surface.cardAlt, marginHorizontal: spacing.md },
  timeline: { backgroundColor: colors.surface.background, borderRadius: radii.lg, padding: spacing.md, marginBottom: spacing.lg },
  timelineTitle: { fontSize: 11, fontWeight: '700', color: colors.text.secondary, textTransform: 'uppercase', marginBottom: spacing.md - 2 },
  timelineRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md - 2, marginBottom: spacing.sm },
  timelineIcon: { fontSize: 16, width: 24 },
  timelineLabel: { fontSize: 13, color: colors.text.secondary, flex: 1 },
  timelineLabelDone: { color: colors.semantic.success, fontWeight: '700' },
  doneDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.semantic.success },
  doneBtn: { borderRadius: radii.lg, padding: 15, alignItems: 'center', marginBottom: spacing.md - 2 },
  doneBtnText: { color: colors.text.inverse, fontWeight: '700', fontSize: 15 },
  homeBtn: { padding: spacing.md, alignItems: 'center' },
  homeBtnText: { color: colors.text.secondary, fontSize: 14 },
});
