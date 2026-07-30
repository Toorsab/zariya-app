import React from 'react';
import { View, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { Text } from '../../ui';
import { colors, spacing, radii } from '../../../theme/tokens';

export const TIME_SLOTS = [
  { key: 'morning', icon: '🌅', label: 'Subah', range: '8:00am – 12:00pm' },
  { key: 'afternoon', icon: '☀️', label: 'Dopahar', range: '12:00pm – 5:00pm' },
  { key: 'evening', icon: '🌙', label: 'Shaam', range: '5:00pm – 9:00pm' },
];

export default function DateTimeStep({
  next7Days,
  selectedDate,
  onSelectDate,
  selectedSlot,
  onSelectSlot,
  accent,
  bg,
  onNext,
}) {
  return (
    <View style={styles.stepContent}>
      <Text style={styles.title}>Kab Aana Hai?</Text>
      <Text style={styles.sub}>Date aur time slot select karein</Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.dateScroller}>
        {next7Days.map(d => {
          const isSelected = selectedDate === d.iso;
          return (
            <TouchableOpacity
              key={d.iso}
              style={[styles.dateChip, isSelected && { backgroundColor: accent, borderColor: accent }]}
              onPress={() => onSelectDate(d.iso)}>
              <Text style={[styles.dateChipText, isSelected && styles.dateChipTextActive]}>
                {d.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <Text style={styles.slotSectionLabel}>Time Slot</Text>
      {TIME_SLOTS.map(slot => {
        const isSelected = selectedSlot === slot.key;
        return (
          <TouchableOpacity
            key={slot.key}
            style={[styles.slotCard, isSelected && { borderColor: accent, backgroundColor: bg }]}
            onPress={() => onSelectSlot(slot.key)}>
            <Text style={styles.slotIcon}>{slot.icon}</Text>
            <View style={{ flex: 1 }}>
              <Text style={[styles.slotLabel, isSelected && { color: accent, fontWeight: '800' }]}>
                {slot.label}
              </Text>
              <Text style={styles.slotRange}>{slot.range}</Text>
            </View>
            {isSelected && (
              <View style={[styles.slotCheck, { backgroundColor: accent }]}>
                <Text style={styles.slotCheckText}>✓</Text>
              </View>
            )}
          </TouchableOpacity>
        );
      })}

      <TouchableOpacity
        style={[styles.nextBtn, { backgroundColor: accent }, (!selectedDate || !selectedSlot) && styles.btnDisabled]}
        onPress={onNext}
        disabled={!selectedDate || !selectedSlot}>
        <Text style={styles.nextBtnText}>Aage Barhen →</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  stepContent: { paddingBottom: 40 },
  title: { fontSize: 22, fontWeight: '800', color: colors.text.primary, marginBottom: spacing.sm - 2 },
  sub: { fontSize: 13, color: colors.text.secondary, marginBottom: spacing.xl },
  dateScroller: { marginBottom: spacing.xl - 2 },
  dateChip: {
    backgroundColor: colors.surface.card, borderRadius: radii.md, paddingVertical: spacing.sm + 2, paddingHorizontal: spacing.lg,
    marginRight: spacing.sm, borderWidth: 1.5, borderColor: colors.surface.border, alignItems: 'center', minWidth: 64,
  },
  dateChipText: { fontSize: 13, fontWeight: '700', color: colors.text.primary },
  dateChipTextActive: { color: colors.text.inverse },
  slotSectionLabel: { fontSize: 12, fontWeight: '700', color: colors.text.secondary, marginBottom: spacing.md - 2, textTransform: 'uppercase', letterSpacing: 0.4 },
  slotCard: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.surface.card, borderRadius: radii.lg, padding: spacing.lg, marginBottom: spacing.md - 2,
    borderWidth: 2, borderColor: colors.surface.border,
  },
  slotIcon: { fontSize: 26 },
  slotLabel: { fontSize: 15, fontWeight: '700', color: colors.text.primary },
  slotRange: { fontSize: 12, color: colors.text.muted, marginTop: 2 },
  slotCheck: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  slotCheckText: { color: colors.text.inverse, fontWeight: '800', fontSize: 13 },
  nextBtn: { borderRadius: radii.lg, padding: spacing.lg, alignItems: 'center', marginTop: spacing.sm },
  nextBtnText: { color: colors.text.inverse, fontWeight: '700', fontSize: 15 },
  btnDisabled: { opacity: 0.4 },
});
