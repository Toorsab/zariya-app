import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text, Card } from '../ui';
import { colors, spacing } from '../../theme/tokens';

const SERVICE_ICONS = { electrician: '⚡', plumber: '🔧', ac_technician: '❄️' };

export default function AccountInfoCard({ profile, experience }) {
  const svcIcon = SERVICE_ICONS[profile?.service_type] || '🔧';
  return (
    <Card variant="dark" style={styles.card}>
      <Text style={styles.cardLabel}>ACCOUNT INFO</Text>
      <View style={styles.row}>
        <Text style={styles.rowIcon}>📱</Text>
        <View style={styles.rowBody}><Text style={styles.rowSub}>Phone</Text><Text style={styles.rowTitle}>{profile?.phone || '—'}</Text></View>
      </View>
      <View style={styles.row}>
        <Text style={styles.rowIcon}>🔧</Text>
        <View style={styles.rowBody}><Text style={styles.rowSub}>Trade</Text><Text style={styles.rowTitle}>{svcIcon} {profile?.service_type?.replace(/_/g, ' ')}</Text></View>
      </View>
      <View style={styles.row}>
        <Text style={styles.rowIcon}>🏙️</Text>
        <View style={styles.rowBody}><Text style={styles.rowSub}>Shehar</Text><Text style={styles.rowTitle}>{profile?.city || '—'}</Text></View>
      </View>
      {experience ? (
        <View style={[styles.row, styles.rowLast]}>
          <Text style={styles.rowIcon}>📅</Text>
          <View style={styles.rowBody}><Text style={styles.rowSub}>Tajruba</Text><Text style={styles.rowTitle}>{experience}</Text></View>
        </View>
      ) : <View style={styles.rowLast} />}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: spacing.lg, marginTop: spacing.md },
  cardLabel: { fontSize: 11, fontWeight: '700', color: colors.text.muted, letterSpacing: 1, textTransform: 'uppercase', marginBottom: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.surface.darkAlt, gap: spacing.md },
  rowLast: { borderBottomWidth: 0 },
  rowIcon: { fontSize: 18, width: 26, textAlign: 'center' },
  rowBody: { flex: 1 },
  rowTitle: { fontSize: 13, fontWeight: '700', color: colors.text.inverse },
  rowSub: { fontSize: 11, color: colors.text.muted, marginTop: 1 },
});
