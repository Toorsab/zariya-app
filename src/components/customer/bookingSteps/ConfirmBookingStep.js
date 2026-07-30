import React from 'react';
import { View, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { Text } from '../../ui';
import { colors, spacing, radii } from '../../../theme/tokens';

export default function ConfirmBookingStep({
  worker,
  combinedName,
  selectedDate,
  selectedSlot,
  formatScheduledDate,
  timeSlotLabel,
  address,
  bg,
  accent,
  totalPrice,
  minJobValue,
  loading,
  onConfirm,
}) {
  return (
    <View style={styles.stepContent}>
      <Text style={styles.title}>Confirm Karein</Text>
      <Text style={styles.sub}>Sab theek hai? Booking confirm karein</Text>
      <View style={styles.card}>
        <View style={styles.row}>
          <Text style={styles.label}>👷 Worker</Text>
          <Text style={styles.value}>{worker?.name || 'System best worker dhoondega'}</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.row}>
          <Text style={styles.label}>🔧 Services</Text>
          <Text style={styles.value}>{combinedName}</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.row}>
          <Text style={styles.label}>📅 Date &amp; Time</Text>
          <Text style={styles.value}>
            {formatScheduledDate(selectedDate)}{'\n'}{timeSlotLabel(selectedSlot)}
          </Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.row}>
          <Text style={styles.label}>📍 Address</Text>
          <Text style={styles.value}>{address}</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.row}>
          <Text style={styles.label}>📞 Rabta</Text>
          <Text style={styles.value}>Booking ke baad chat / call</Text>
        </View>
        <View style={styles.divider} />
        <View style={[styles.row, { backgroundColor: bg }]}>
          <Text style={[styles.label, styles.totalLabel]}>💰 Total Price</Text>
          <Text style={[styles.value, { color: accent, fontSize: 16 }]}>Rs. {totalPrice}</Text>
        </View>
      </View>

      {minJobValue > 0 && totalPrice < minJobValue && (
        <View style={styles.warningCard}>
          <Text style={styles.warningText}>
            ⚠️ Is booking ki minimum value Rs. {minJobValue} hai — yeh booking block ho sakti hai.
          </Text>
        </View>
      )}

      <View style={styles.noteCard}>
        <Text style={styles.noteText}>
          ℹ️ Yeh price estimate hai. Agar kaam zyada complex nikla toh worker se baat karein.
        </Text>
      </View>
      <TouchableOpacity style={[styles.nextBtn, { backgroundColor: accent }]} onPress={onConfirm} disabled={loading}>
        {loading
          ? <ActivityIndicator color={colors.text.inverse} />
          : <Text style={styles.nextBtnText}>✅ Booking Confirm Karein</Text>
        }
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  stepContent: { paddingBottom: 40 },
  title: { fontSize: 22, fontWeight: '800', color: colors.text.primary, marginBottom: spacing.sm - 2 },
  sub: { fontSize: 13, color: colors.text.secondary, marginBottom: spacing.xl },
  card: {
    backgroundColor: colors.surface.card, borderRadius: radii.xl, overflow: 'hidden', marginBottom: spacing.md + 2,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 2,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', padding: spacing.md + 2 },
  label: { fontSize: 13, color: colors.text.secondary, flex: 1 },
  totalLabel: { fontWeight: '800', color: colors.text.primary },
  value: { fontSize: 13, fontWeight: '700', color: colors.text.primary, flex: 2, textAlign: 'right' },
  divider: { height: 1, backgroundColor: colors.surface.cardAlt, marginHorizontal: spacing.md + 2 },
  warningCard: {
    backgroundColor: colors.semantic.warningLight, borderRadius: radii.md, padding: spacing.md, marginBottom: spacing.md,
    borderWidth: 1, borderColor: colors.semantic.warning + '55',
  },
  warningText: { fontSize: 12, color: colors.semantic.warningDark, lineHeight: 18 },
  noteCard: {
    backgroundColor: colors.semantic.infoLight, borderRadius: radii.md, padding: spacing.md, marginBottom: spacing.lg,
    borderWidth: 1, borderColor: colors.semantic.info + '55',
  },
  noteText: { fontSize: 12, color: colors.semantic.info, lineHeight: 18 },
  nextBtn: { borderRadius: radii.lg, padding: spacing.lg, alignItems: 'center', marginTop: spacing.sm },
  nextBtnText: { color: colors.text.inverse, fontWeight: '700', fontSize: 15 },
});
