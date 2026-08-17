import React from 'react';
import { TouchableOpacity, View, StyleSheet } from 'react-native';
import { Text, Card, Badge, Avatar, Icon, Divider } from '../ui';
import { spacing, radii } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";

// Phase 3: this card used to carry the status-advance button (On My Way /
// Arrived / Start Job / Job Complete), a Chat/View-Route row, and a
// dispute button — all of that is now on WorkerActiveJobScreen, which the
// worker is auto-navigated to right after accepting an offer (and can
// return to by tapping this card). This card is a glance-only summary +
// single tap target now, so there's one place these actions live instead
// of two.
function WorkerJobCard({
  item,
  unreadCount,
  onPress
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  const badgeLabel = item.status.replace('_', ' ').toUpperCase();
  return <TouchableOpacity activeOpacity={0.8} onPress={onPress}>
      <Card style={styles.card}>
        <View style={styles.top}>
          <View style={styles.customerWrap}>
            <Avatar name={item.customer?.name} size="md" />
            <View style={styles.customerTextWrap}>
              <Text variant="bodyStrong" numberOfLines={1}>{item.customer?.name || '—'}</Text>
              <View style={styles.inlineRow}>
                <Icon name="navigation" size="xs" color="secondary" />
                <Text variant="caption" color="secondary" style={styles.inlineText} numberOfLines={1}>Tap to open job</Text>
              </View>
            </View>
          </View>
          <View style={styles.rightWrap}>
            <Badge variant="info">{badgeLabel}</Badge>
            {unreadCount > 0 && <View style={styles.unreadBadge}>
                <Text style={styles.unreadBadgeText}>{unreadCount}</Text>
              </View>}
          </View>
        </View>

        <Divider spacing="md" />

        <View style={styles.inlineRow}>
          <Icon name="map-pin" size="sm" color="secondary" />
          <Text variant="body" color="secondary" style={styles.inlineText} numberOfLines={2}>{item.address}</Text>
        </View>
        {item.sub_service_name ? <View style={styles.inlineRow}>
            <Icon name="tool" size="sm" color="secondary" />
            <Text variant="label" style={styles.inlineText}>{item.sub_service_name}</Text>
          </View> : null}
        <Text variant="caption" color="muted" style={styles.timeLine}>
          {new Date(item.created_at).toLocaleString('en-PK', {
          hour: '2-digit',
          minute: '2-digit',
          day: 'numeric',
          month: 'short'
        })}
        </Text>

        <View style={styles.earningsRow}>
          <Text variant="caption" color="secondary">Your Earnings</Text>
          <Text variant="bodyStrong" style={{
          color: colors.semantic.success
        }}>
            {item.worker_earning ? `Rs. ${item.worker_earning}` : 'Rs. 800 – 1,500'}
          </Text>
        </View>
      </Card>
    </TouchableOpacity>;
}

export default React.memo(WorkerJobCard);
const createStyles = colors => StyleSheet.create({
  card: {
    marginBottom: spacing.md
  },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md
  },
  customerWrap: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginRight: spacing.sm
  },
  customerTextWrap: {
    flex: 1,
    minWidth: 0
  },
  rightWrap: {
    alignItems: 'flex-end',
    gap: spacing.xs
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.xs
  },
  inlineText: {
    flex: 1
  },
  timeLine: {
    marginBottom: spacing.md
  },
  earningsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: colors.surface.background,
    borderRadius: radii.md,
    padding: spacing.md
  },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.semantic.danger,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6
  },
  unreadBadgeText: {
    color: colors.text.inverse,
    fontSize: 11,
    fontWeight: '800'
  }
});
