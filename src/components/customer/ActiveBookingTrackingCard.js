import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text, Card, Icon, Avatar } from '../ui';
import { spacing, radii } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
const STATUS_META = {
  pending: {
    label: 'Finding a worker...',
    icon: 'search'
  },
  accepted: {
    label: 'Worker accepted',
    icon: 'check-circle'
  },
  on_the_way: {
    label: 'Worker is on the way',
    icon: 'navigation'
  },
  arrived: {
    label: 'Worker has arrived',
    icon: 'map-pin'
  },
  in_progress: {
    label: 'Job in progress',
    icon: 'tool'
  }
};
export default function ActiveBookingTrackingCard({
  activeBooking,
  etaMinutes,
  distanceKm,
  onChatPress,
  onBookingsPress
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  const meta = STATUS_META[activeBooking.status] || {
    label: 'Booking active',
    icon: 'clock'
  };
  return <Card style={styles.card} variant="flat">
      <View style={styles.statusRow}>
        <Icon name={meta.icon} size="md" color="default" style={{
        marginRight: spacing.sm
      }} />
        <Text style={{
        color: colors.text.primary,
        fontSize: 18,
        fontWeight: '800',
        flex: 1
      }}>
          {meta.label}
        </Text>
      </View>
      {activeBooking.worker?.name && <View style={styles.workerRow}>
          <Avatar name={activeBooking.worker.name} size="sm" />
          <Text style={{
        color: colors.text.muted,
        fontSize: 14
      }}> {activeBooking.worker.name}</Text>
        </View>}

      {etaMinutes != null && <View style={styles.etaRow}>
          <View style={styles.etaBox}>
            <Text style={styles.etaValue}>{etaMinutes} min</Text>
            <Text style={styles.etaLabel}>ETA</Text>
          </View>
          {distanceKm != null && <View style={styles.etaBox}>
              <Text style={styles.etaValue}>{distanceKm} km</Text>
              <Text style={styles.etaLabel}>Distance</Text>
            </View>}
        </View>}

      {activeBooking.status === 'pending' && <Text variant="caption" style={{
      color: colors.text.muted,
      marginBottom: spacing.md
    }}>
          As soon as a worker accepts, their location will show up here.
        </Text>}

      <View style={styles.btnsRow}>
        <TouchableOpacity style={styles.chatBtn} onPress={onChatPress}>
          <Icon name="message-circle" size="sm" color="inverse" />
          <Text style={{
          color: colors.text.inverse,
          fontWeight: '700',
          fontSize: 13
        }}> Chat</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.bookingsBtn} onPress={onBookingsPress}>
          <Text style={{
          color: colors.brand.default,
          fontWeight: '700',
          fontSize: 13
        }}>View Booking</Text>
        </TouchableOpacity>
      </View>
    </Card>;
}
// THEME FIX (#Issueii): card/ETA boxes were pinned to the always-dark
// surface.dark*/inverse tokens — now follow the active theme.
const createStyles = colors => StyleSheet.create({
  card: {
    margin: spacing.lg,
    backgroundColor: colors.surface.cardAlt,
    borderColor: colors.surface.border
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm
  },
  workerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.lg
  },
  etaRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.lg
  },
  etaBox: {
    flex: 1,
    backgroundColor: colors.surface.card,
    borderRadius: radii.md,
    padding: 14,
    alignItems: 'center'
  },
  etaValue: {
    color: colors.text.primary,
    fontSize: 18,
    fontWeight: '800'
  },
  etaLabel: {
    color: colors.text.muted,
    fontSize: 11,
    marginTop: 2
  },
  btnsRow: {
    flexDirection: 'row',
    gap: spacing.md
  },
  chatBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brand.default,
    borderRadius: radii.md,
    padding: spacing.md
  },
  bookingsBtn: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: colors.brand.default,
    borderRadius: radii.md,
    padding: spacing.md,
    alignItems: 'center'
  }
});