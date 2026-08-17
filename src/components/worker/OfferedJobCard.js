import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text, Card, Button, Icon } from '../ui';
import { spacing, radii } from '../../theme/tokens';

// WORKER MATCHING REDESIGN: this is a booking_offers row, not a bookings
// row this worker owns yet — booking.worker_id is still NULL. Accept/
// Reject call the atomic accept_booking_offer()/reject_booking_offer()
// RPCs (see WorkerHomeScreen's respondToOffer), never a plain
// bookings.update() — the DB won't allow that path for an unassigned
// booking anymore.
import { useTheme } from "../../theme/ThemeContext";
function OfferedJobCard({
  offer,
  responding,
  onAccept,
  onReject,
  highlighted
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  const booking = offer.booking || {};
  return <Card style={[styles.card, highlighted && styles.cardHighlighted]}>
      <View style={styles.row}>
        <Text variant="bodyStrong" style={styles.nameText} numberOfLines={1}>{booking.customer?.name || 'Customer'}</Text>
        <View style={styles.offerBadge}>
          <Text style={{
          color: colors.text.inverse,
          fontSize: 11,
          fontWeight: '700'
        }}>New Offer</Text>
        </View>
      </View>
      <Text variant="caption" color="secondary" style={{
      marginTop: 2
    }}>
        {booking.sub_service_name || booking.service_type}
      </Text>
      {!!booking.address && <View style={styles.addressRow}>
          <Icon name="map-pin" size="xs" color="secondary" />
          <Text variant="caption" color="secondary" numberOfLines={2} style={styles.addressText}> {booking.address}</Text>
        </View>}
      {!!booking.price && <Text variant="bodyStrong" style={{
      marginTop: spacing.xs,
      color: colors.brand.default
    }}>
          Rs. {booking.price}
        </Text>}
      <View style={styles.actions}>
        <Button variant="secondary" size="sm" style={{
        flex: 1
      }} disabled={responding} onPress={() => onReject(offer)}>
          Reject
        </Button>
        <Button size="sm" style={{
        flex: 1
      }} loading={responding} disabled={responding} onPress={() => onAccept(offer)}>
          Accept
        </Button>
      </View>
    </Card>;
}
export default React.memo(OfferedJobCard);
const createStyles = colors => StyleSheet.create({
  card: {
    marginBottom: spacing.sm,
    borderWidth: 2,
    borderColor: colors.brand.default
  },
  // Notification deep-link target (zariya://requests?bookingId=...) — marks
  // which offer the worker actually tapped through for, since the list can
  // otherwise hold several pending offers at once.
  cardHighlighted: {
    borderWidth: 3,
    borderColor: colors.semantic.warning
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  nameText: {
    flex: 1,
    minWidth: 0,
    marginRight: spacing.sm
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: spacing.xs
  },
  addressText: {
    flexShrink: 1
  },
  offerBadge: {
    backgroundColor: colors.brand.default,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md
  }
});