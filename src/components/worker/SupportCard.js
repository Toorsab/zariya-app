import React from 'react';
import { TouchableOpacity, Linking, StyleSheet } from 'react-native';
import { Text, Card } from '../ui';
import { colors, spacing, radii } from '../../theme/tokens';

export default function SupportCard({ whatsappNumber }) {
  return (
    <Card variant="dark" style={styles.card}>
      <Text style={styles.cardLabel}>SUPPORT</Text>
      <Text style={styles.desc}>Kaam ya payment mein masla? Hum se baat karein.</Text>
      <TouchableOpacity
        style={styles.whatsappBtn}
        onPress={() => Linking.openURL(`https://wa.me/${whatsappNumber}?text=Zariya+app+mein+madad+chahiye`)}
      >
        <Text style={styles.whatsappBtnText}>💬 WhatsApp pe Rabta Karein</Text>
      </TouchableOpacity>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: spacing.lg, marginTop: spacing.md, marginBottom: spacing.xl },
  cardLabel: { fontSize: 11, fontWeight: '700', color: colors.text.muted, letterSpacing: 1, textTransform: 'uppercase', marginBottom: spacing.md },
  desc: { fontSize: 13, color: colors.text.muted, marginBottom: spacing.md, lineHeight: 20 },
  whatsappBtn: { backgroundColor: colors.brand.whatsapp, borderRadius: radii.pill, padding: spacing.lg, alignItems: 'center' },
  whatsappBtnText: { color: colors.text.inverse, fontWeight: '700', fontSize: 14 },
});
