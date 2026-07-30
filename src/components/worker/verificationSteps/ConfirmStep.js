import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text, Button } from '../../ui';
import { colors, spacing, radii } from '../../../theme/tokens';

export default function ConfirmStep({ cnic, phone, serviceType, experience, selfieUrl, loading, onSubmit }) {
  return (
    <View>
      <Text style={styles.icon}>✅</Text>
      <Text style={styles.title}>Confirm Karein</Text>
      <Text style={styles.desc}>Sab details check karein aur submit karein</Text>
      <View style={styles.card}>
        <View style={styles.row}>
          <Text style={styles.label}>🪪 CNIC</Text>
          <Text style={styles.value}>{cnic}</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.row}>
          <Text style={styles.label}>📱 Phone</Text>
          <Text style={styles.value}>{phone}</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.row}>
          <Text style={styles.label}>🔧 Trade</Text>
          <Text style={styles.value}>{serviceType?.replace('_', ' ')}</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.row}>
          <Text style={styles.label}>📅 Tajruba</Text>
          <Text style={styles.value}>{experience}</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.row}>
          <Text style={styles.label}>🤳 Selfie</Text>
          <Text style={styles.value}>{selfieUrl ? '✓ Liya Gaya' : '—'}</Text>
        </View>
      </View>
      <View style={styles.infoBox}>
        <Text style={styles.infoText}>📋 Admin 24-48 ghante mein review karega. Tab tak aap app use kar sakte hain lekin bookings accept nahi hogi.</Text>
      </View>
      <Button variant="successSolid" onPress={onSubmit} disabled={loading} loading={loading}>
        ✅ Verification Submit Karein
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  icon: { fontSize: 48, marginBottom: spacing.md },
  title: { fontSize: 24, fontWeight: '800', color: colors.text.primary, marginBottom: spacing.xs + 2 },
  desc: { fontSize: 14, color: colors.text.secondary, marginBottom: spacing.xl },
  card: {
    backgroundColor: colors.surface.card, borderRadius: radii.xl, overflow: 'hidden', marginBottom: spacing.md + 2,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 2,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: spacing.md + 2 },
  label: { fontSize: 13, color: colors.text.secondary },
  value: { fontSize: 13, fontWeight: '700', color: colors.text.primary },
  divider: { height: 1, backgroundColor: colors.surface.cardAlt, marginHorizontal: spacing.md + 2 },
  infoBox: {
    backgroundColor: colors.surface.cardAlt, borderRadius: radii.md, padding: spacing.md, marginBottom: spacing.lg,
  },
  infoText: { fontSize: 12, color: colors.text.secondary, lineHeight: 18 },
});
