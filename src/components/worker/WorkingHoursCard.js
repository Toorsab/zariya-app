import React from 'react';
import { View, Switch, StyleSheet } from 'react-native';
import { Text, Card, Icon } from '../ui';
import { colors, spacing } from '../../theme/tokens';

const SLOTS = [
  { key: 'morning',   icon: 'sunrise', label: 'Subah (Sawer)', hours: '8am – 12pm' },
  { key: 'afternoon', icon: 'sun',     label: 'Dopahar',        hours: '12pm – 5pm' },
  { key: 'evening',   icon: 'moon',    label: 'Shaam',          hours: '5pm – 9pm'  },
];

export default function WorkingHoursCard({ workingHours, togglingHours, onToggle }) {
  return (
    <Card variant="dark" style={styles.card}>
      <Text style={styles.cardLabel}>AVAILABILITY</Text>
      {SLOTS.map((slot, idx) => (
        <View key={slot.key} style={[styles.row, idx === SLOTS.length - 1 && styles.rowLast]}>
          <Icon name={slot.icon} size="sm" color="muted" style={styles.rowIcon} />
          <View style={styles.rowBody}>
            <Text style={styles.rowTitle}>{slot.label}</Text>
            <Text style={styles.rowSub}>{slot.hours}</Text>
          </View>
          <Switch
            value={workingHours[slot.key] ?? false}
            onValueChange={() => onToggle(slot.key)}
            trackColor={{ false: colors.surface.border, true: colors.semantic.success }}
            thumbColor={colors.text.inverse}
            disabled={togglingHours}
          />
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: spacing.lg, marginTop: spacing.md },
  cardLabel: { fontSize: 11, fontWeight: '700', color: colors.text.muted, letterSpacing: 1, textTransform: 'uppercase', marginBottom: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.surface.darkAlt, gap: spacing.md },
  rowLast: { borderBottomWidth: 0 },
  rowIcon: { width: 26 },
  rowBody: { flex: 1 },
  rowTitle: { fontSize: 13, fontWeight: '700', color: colors.text.inverse },
  rowSub: { fontSize: 11, color: colors.text.muted, marginTop: 1 },
});
