import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text, Card, Badge, Button } from '../ui';
import { colors, spacing, radii } from '../../theme/tokens';
import { isChatActive } from '../../lib/chat';

// Extracted 1:1 from WorkerHomeScreen.js's renderItem — same fields, same
// conditions, same copy. Nothing about *when* buttons show or what they do
// has changed; only how it's composed and styled.
function WorkerJobCard({
  item,
  queued,
  next,
  remainingSeconds,
  unreadCount,
  onAccept,
  onChatPress,
  onMapPress,
  onReject,
  onDispute,
  formatScheduledWhen,
}) {
  const badgeVariant = queued ? 'scheduled' : item.status === 'pending' ? 'new' : 'info';
  const badgeLabel = queued
    ? '📅 SCHEDULED'
    : item.status === 'pending'
    ? 'NEW'
    : item.status.replace('_', ' ').toUpperCase();

  return (
    <Card style={styles.card}>
      <View style={styles.top}>
        <View style={styles.customerWrap}>
          <View style={styles.custAvatar}>
            <Text style={styles.custAvatarText}>
              {item.customer?.name?.[0]?.toUpperCase() || '?'}
            </Text>
          </View>
          <View>
            <Text variant="bodyStrong">{item.customer?.name || '—'}</Text>
            {isChatActive(item.status) ? (
              <Text variant="caption" color="secondary">💬 Chat / Call se rabta</Text>
            ) : null}
          </View>
        </View>
        <Badge variant={badgeVariant}>{badgeLabel}</Badge>
      </View>

      <View style={styles.divider} />

      <Text variant="body" color="secondary" style={styles.line}>📍 {item.address}</Text>
      {item.sub_service_name ? (
        <Text variant="label" style={styles.line}>🔧 {item.sub_service_name}</Text>
      ) : null}
      {item.price > 0 ? (
        <Text variant="label" style={[styles.line, { color: colors.brand.default }]}>💰 Rs. {item.price}</Text>
      ) : null}
      <Text variant="caption" color="muted" style={styles.timeLine}>
        {new Date(item.created_at).toLocaleString('en-PK', {
          hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short',
        })}
      </Text>

      {item.status === 'pending' && remainingSeconds !== undefined && (
        <Text
          variant="label"
          style={[styles.timer, { color: remainingSeconds <= 10 ? colors.semantic.danger : colors.brand.default }]}
        >
          ⏱ {remainingSeconds} seconds mein expire ho ga
        </Text>
      )}

      {queued && (
        <View style={styles.scheduledNotice}>
          <Text variant="caption" style={{ color: colors.semantic.scheduled, lineHeight: 17 }}>
            📅 Yeh kaam abhi ke liye nahi — {formatScheduledWhen(item)} ko schedule hai.
            Waqt kareeb aane par notification milega.
          </Text>
        </View>
      )}

      <View style={styles.earningsRow}>
        <Text variant="caption" color="secondary">Aapki Kamai</Text>
        <Text variant="bodyStrong" style={{ color: colors.semantic.success }}>
          {item.worker_earning ? `Rs. ${item.worker_earning}` : 'Rs. 800 – 1,500'}
        </Text>
      </View>

      {next && !queued && (
        <Button
          variant={item.status === 'pending' ? 'success' : 'primary'}
          onPress={onAccept}
          style={styles.actionBtn}
        >
          {next.label}
        </Button>
      )}

      {isChatActive(item.status) && item.customer_id && (
        <TouchableOpacity style={styles.chatBtn} onPress={onChatPress}>
          <Text style={styles.chatBtnText}>💬 Customer Se Chat</Text>
          {unreadCount > 0 && (
            <View style={styles.unreadBadge}>
              <Text style={styles.unreadBadgeText}>{unreadCount}</Text>
            </View>
          )}
        </TouchableOpacity>
      )}

      {isChatActive(item.status) && !queued && (
        <TouchableOpacity style={styles.mapBtn} onPress={onMapPress}>
          <Text style={styles.mapBtnText}>🗺️ Route Dekhein</Text>
        </TouchableOpacity>
      )}

      {item.status === 'pending' && (
        <Button variant="danger" size="sm" onPress={onReject} style={styles.rejectBtn}>
          ✕ Inkaar Karein
        </Button>
      )}

      {item.status !== 'pending' && (
        <Button variant="danger" size="sm" onPress={onDispute} style={styles.disputeBtn}>
          ⚠️ Masla Hai? Dispute Raise Karein
        </Button>
      )}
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
  custAvatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.text.primary, alignItems: 'center', justifyContent: 'center' },
  custAvatarText: { color: colors.text.inverse, fontWeight: '800', fontSize: 16 },
  divider: { height: 1, backgroundColor: colors.surface.border, marginBottom: spacing.md },
  line: { marginBottom: spacing.xs },
  timeLine: { marginBottom: spacing.md },
  timer: { fontWeight: '700', marginBottom: spacing.md },
  scheduledNotice: { backgroundColor: colors.semantic.scheduledLight, borderRadius: radii.md, padding: spacing.md, marginBottom: spacing.md },
  earningsRow: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: colors.surface.background, borderRadius: radii.md, padding: spacing.md, marginBottom: spacing.md },
  actionBtn: { marginBottom: spacing.sm },
  rejectBtn: { marginTop: spacing.sm },
  disputeBtn: { marginTop: spacing.sm },
  chatBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.surface.darkAlt, borderRadius: radii.md, padding: 11, marginTop: spacing.md,
    borderWidth: 1, borderColor: colors.brand.default + '55',
  },
  chatBtnText: { color: colors.brand.default, fontSize: 13, fontWeight: '700' },
  mapBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.surface.dark, borderRadius: radii.md, padding: 11, marginTop: spacing.sm,
    borderWidth: 1, borderColor: colors.surface.darkAlt,
  },
  mapBtnText: { color: colors.text.inverse, fontSize: 13, fontWeight: '700' },
  unreadBadge: {
    minWidth: 20, height: 20, borderRadius: 10, backgroundColor: colors.semantic.danger,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, marginLeft: spacing.sm,
  },
  unreadBadgeText: { color: colors.text.inverse, fontSize: 11, fontWeight: '800' },
});
