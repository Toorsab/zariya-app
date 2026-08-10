import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text, Card, Icon, Avatar } from '../ui';
import { colors, spacing, radii } from '../../theme/tokens';

const STATUS_META = {
  pending:     { label: 'Worker dhoonda ja raha hai...', icon: 'search' },
  accepted:    { label: 'Worker ne accept kar liya',     icon: 'check-circle' },
  on_the_way:  { label: 'Worker aa raha hai',            icon: 'navigation' },
  arrived:     { label: 'Worker pahunch gaya hai',       icon: 'map-pin' },
  in_progress: { label: 'Kaam shuru ho gaya hai',        icon: 'tool' },
};

export default function ActiveBookingTrackingCard({
  activeBooking,
  etaMinutes,
  distanceKm,
  onChatPress,
  onBookingsPress,
}) {
  const meta = STATUS_META[activeBooking.status] || { label: 'Booking active hai', icon: 'clock' };
  return (
    <Card style={styles.card} variant="flat">
      <View style={styles.statusRow}>
        <Icon name={meta.icon} size="md" color="default" style={{ marginRight: spacing.sm }} />
        <Text style={{ color: colors.text.inverse, fontSize: 18, fontWeight: '800', flex: 1 }}>
          {meta.label}
        </Text>
      </View>
      {activeBooking.worker?.name && (
        <View style={styles.workerRow}>
          <Avatar name={activeBooking.worker.name} size="sm" />
          <Text style={{ color: colors.text.muted, fontSize: 14 }}> {activeBooking.worker.name}</Text>
        </View>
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
          <Icon name="message-circle" size="sm" color="inverse" />
          <Text style={{ color: colors.text.inverse, fontWeight: '700', fontSize: 13 }}> Chat</Text>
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
  statusRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  workerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.lg },
  etaRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.lg },
  etaBox: { flex: 1, backgroundColor: colors.surface.dark, borderRadius: radii.md, padding: 14, alignItems: 'center' },
  etaValue: { color: colors.text.inverse, fontSize: 18, fontWeight: '800' },
  etaLabel: { color: colors.text.muted, fontSize: 11, marginTop: 2 },
  btnsRow: { flexDirection: 'row', gap: spacing.md },
  chatBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brand.default, borderRadius: radii.md, padding: spacing.md },
  bookingsBtn: { flex: 1, borderWidth: 1.5, borderColor: colors.brand.default, borderRadius: radii.md, padding: spacing.md, alignItems: 'center' },
});
