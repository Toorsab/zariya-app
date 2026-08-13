import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text, Card, Badge, Button, Avatar, Icon, Divider } from '../ui';
import { colors, spacing, radii } from '../../theme/tokens';
import { isChatActive } from '../../lib/chat';

// Extracted 1:1 from WorkerHomeScreen.js's renderItem — same fields, same
// conditions, same copy/behavior. This pass replaces the emoji-prefixed
// text lines and hand-rolled avatar circle with the shared Avatar/Icon/
// Divider primitives so this card matches the rest of the design system;
// no prop or callback contract changed.
function WorkerJobCard({
  item,
  next,
  unreadCount,
  onAccept,
  onChatPress,
  onMapPress,
  onDispute,
}) {
  // Dead-code cleanup: 'pending' branches removed. WorkerJobCard only
  // renders rows from the worker's own `bookings` list (worker_id = them),
  // which is only ever populated once an offer is accepted — so
  // item.status can never actually be 'pending' here. See
  // OfferedJobCard.js for the pre-accept "new offer" UI.
  const badgeVariant = 'info';
  const badgeLabel = item.status.replace('_', ' ').toUpperCase();

  return (
    <Card style={styles.card}>
      <View style={styles.top}>
        <View style={styles.customerWrap}>
          <Avatar name={item.customer?.name} size="md" />
          <View>
            <Text variant="bodyStrong">{item.customer?.name || '—'}</Text>
            {isChatActive(item.status) ? (
              <View style={styles.inlineRow}>
                <Icon name="message-circle" size="xs" color="secondary" />
                <Text variant="caption" color="secondary" style={styles.inlineText}>Contact via Chat / Call</Text>
              </View>
            ) : null}
          </View>
        </View>
        <Badge variant={badgeVariant}>{badgeLabel}</Badge>
      </View>

      <Divider spacing="md" />

      <View style={styles.inlineRow}>
        <Icon name="map-pin" size="sm" color="secondary" />
        <Text variant="body" color="secondary" style={styles.inlineText} numberOfLines={2}>{item.address}</Text>
      </View>
      {item.sub_service_name ? (
        <View style={styles.inlineRow}>
          <Icon name="tool" size="sm" color="secondary" />
          <Text variant="label" style={styles.inlineText}>{item.sub_service_name}</Text>
        </View>
      ) : null}
      <Text variant="caption" color="muted" style={styles.timeLine}>
        {new Date(item.created_at).toLocaleString('en-PK', {
          hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short',
        })}
      </Text>

      <View style={styles.earningsRow}>
        <Text variant="caption" color="secondary">Your Earnings</Text>
        <Text variant="bodyStrong" style={{ color: colors.semantic.success }}>
          {item.worker_earning ? `Rs. ${item.worker_earning}` : 'Rs. 800 – 1,500'}
        </Text>
      </View>

      {/* BUG FIX (unclear-primary-cta): the status-change button, "Chat
          with Customer", and "View Route" used to all look like similarly
          weighted, full-width, filled buttons stacked on top of each
          other — nothing set the actual primary action (advancing the job
          status) apart from the other two. Chat and Map are now a single
          lighter, outlined, side-by-side secondary row so the status
          button is unambiguously the one primary CTA. */}
      {next && (
        <Button variant="primary" onPress={onAccept} style={styles.actionBtn}>
          {next.label}
        </Button>
      )}

      {isChatActive(item.status) ? (
        <View style={styles.secondaryRow}>
          {isChatActive(item.status) && item.customer_id && (
            <TouchableOpacity style={styles.secondaryBtn} onPress={onChatPress}>
              <Icon name="message-circle" size="sm" color="secondary" />
              <Text style={styles.secondaryBtnText}>Chat</Text>
              {unreadCount > 0 && (
                <View style={styles.unreadBadge}>
                  <Text style={styles.unreadBadgeText}>{unreadCount}</Text>
                </View>
              )}
            </TouchableOpacity>
          )}

          {isChatActive(item.status) && (
            <TouchableOpacity style={styles.secondaryBtn} onPress={onMapPress}>
              <Icon name="map" size="sm" color="secondary" />
              <Text style={styles.secondaryBtnText}>View Route</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : null}

      <Button variant="ghost" size="sm" onPress={onDispute} style={styles.disputeBtn}>
        Have an Issue? Raise a Dispute
      </Button>
    </Card>
  );
}

// PERFORMANCE: FlatList row (WorkerHomeScreen) — React.memo skips re-render
// when its own props are unchanged. No logic change.
export default React.memo(WorkerJobCard);

const styles = StyleSheet.create({
  card: { marginBottom: spacing.md },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md },
  customerWrap: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginBottom: spacing.xs },
  inlineText: { flex: 1 },
  timeLine: { marginBottom: spacing.md },
  earningsRow: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: colors.surface.background, borderRadius: radii.md, padding: spacing.md, marginBottom: spacing.md },
  actionBtn: { marginBottom: spacing.sm },
  disputeBtn: { marginTop: spacing.sm },
  secondaryRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  secondaryBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs,
    backgroundColor: 'transparent', borderRadius: radii.md, paddingVertical: 10,
    borderWidth: 1, borderColor: colors.surface.border,
  },
  secondaryBtnText: { color: colors.text.secondary, fontSize: 13, fontWeight: '600' },
  unreadBadge: {
    minWidth: 20, height: 20, borderRadius: 10, backgroundColor: colors.semantic.danger,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, marginLeft: spacing.sm,
  },
  unreadBadgeText: { color: colors.text.inverse, fontSize: 11, fontWeight: '800' },
});
