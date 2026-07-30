import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text, Card } from '../ui';
import { colors, spacing, radii } from '../../theme/tokens';

const STATUS_LABELS = {
  pending: 'Worker dhoonda ja raha hai...',
  accepted: 'Worker ne accept kar liya',
  on_the_way: 'Worker aa raha hai',
  arrived: 'Worker pahunch gaya hai',
  in_progress: 'Kaam shuru ho gaya hai',
};

export default function ActiveBookingTrackingCard({
  activeBooking,
  etaMinutes,
  distanceKm,
  onChatPress,
  onBookingsPress,
}) {
  return (
    <Card style={styles.card} variant="flat">
      <Text style={{ color: colors.text.inverse, fontSize: 18, fontWeight: '800', marginBottom: spacing.sm }}>
        {STATUS_LABELS[activeBooking.status] || 'Booking active hai'}
      </Text>
      {activeBooking.worker?.name && (
        <Text style={{ color: colors.text.muted, fontSize: 14, marginBottom: spacing.lg }}>
          👷 {activeBooking.worker.name}
        </Text>
      )}

      {etaMinutes != null && (
        <View style={styles.etaRow}>
          <View style={styles.etaBox}>
            <Text style={styles.etaValue}>{etaMinutes} min</Text>
            <Text style={styles.etaLabel}>ETA</Text>
          </View>
          {distanceKm != null && (
            <View style={styles.etaBox}>
              <Text style={styles.etaValue}>{distanceKm} km</Text>
              <Text style={styles.etaLabel}>Distance</Text>
            </View>
          )}
        </View>
      )}

      {activeBooking.status === 'pending' && (
        <Text variant="caption" style={{ color: colors.text.muted, marginBottom: spacing.md }}>
          Worker jaise hi accept karega, location yahan dikhna shuru ho jayegi.
        </Text>
      )}

      <View style={styles.btnsRow}>
        <TouchableOpacity style={styles.chatBtn} onPress={onChatPress}>
          <Text style={{ color: colors.text.inverse, fontWeight: '700', fontSize: 13 }}>💬 Chat</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.bookingsBtn} onPress={onBookingsPress}>
          <Text style={{ color: colors.brand.default, fontWeight: '700', fontSize: 13 }}>Booking Dekhein</Text>
        </TouchableOpacity>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    margin: spacing.lg, backgroundColor: colors.surface.darkAlt, borderColor: colors.surface.darkAlt,
  },
  etaRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.lg },
  etaBox: { flex: 1, backgroundColor: colors.surface.dark, borderRadius: radii.md, padding: 14, alignItems: 'center' },
  etaValue: { color: colors.text.inverse, fontSize: 18, fontWeight: '800' },
  etaLabel: { color: colors.text.muted, fontSize: 11, marginTop: 2 },
  btnsRow: { flexDirection: 'row', gap: spacing.md },
  chatBtn: { flex: 1, backgroundColor: colors.brand.default, borderRadius: radii.md, padding: spacing.md, alignItems: 'center' },
  bookingsBtn: { flex: 1, borderWidth: 1.5, borderColor: colors.brand.default, borderRadius: radii.md, padding: spacing.md, alignItems: 'center' },
});
