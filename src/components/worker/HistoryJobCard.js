import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text, Card, Badge, Button, Avatar, Icon } from '../ui';
import { spacing } from '../../theme/tokens';

// Usage: <HistoryJobCard item={item} onDispute={(item) => ...} />
import { useTheme } from "../../theme/ThemeContext";
function HistoryJobCard({
  item,
  onDispute
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  const commissionPct = item.price > 0 ? Math.round((item.commission_amount || 0) / item.price * 100) : 0;
  const isCompleted = item.status === 'completed';
  return <Card style={styles.card}>
      <View style={styles.row}>
        <Avatar name={item.customer?.name} size="md" />
        <View style={{
        flex: 1
      }}>
          <Text variant="bodyStrong">{item.customer?.name}</Text>
          {item.sub_service_name ? <View style={styles.inlineRow}>
              <Icon name="tool" size="xs" color="secondary" />
              <Text variant="caption" color="secondary" style={styles.inlineText}> {item.sub_service_name}</Text>
            </View> : null}
          <View style={styles.inlineRow}>
            <Icon name="map-pin" size="xs" color="secondary" />
            <Text variant="caption" color="secondary" style={styles.inlineText}> {item.address}</Text>
          </View>
          {isCompleted && item.worker_earning > 0 && <>
              <Text variant="caption" style={[styles.line, {
            color: colors.semantic.success,
            fontWeight: '700'
          }]}>
                Rs. {item.worker_earning} earned
              </Text>
              {item.commission_amount > 0 && <Text variant="caption" color="muted" style={styles.line}>
                  Platform: Rs. {item.commission_amount} ({commissionPct}%)
                </Text>}
            </>}
          <Text variant="caption" color="muted">
            {new Date(item.created_at).toLocaleDateString('en-PK', {
            day: 'numeric',
            month: 'short',
            year: 'numeric'
          })}
          </Text>
        </View>
        <Badge variant={isCompleted ? 'success' : 'danger'}>
          {isCompleted ? 'Done' : 'Cancel'}
        </Badge>
      </View>
      {item.rating > 0 && <View style={styles.ratingRow}>
          <Text variant="caption" style={{
        color: colors.text.secondary,
        marginRight: spacing.xs
      }}>Customer rating:</Text>
          {Array.from({
        length: 5
      }).map((_, i) => <Icon key={i} name="star" size="xs" color={i < item.rating ? 'default' : 'muted'} />)}
        </View>}
      {/* GAP FIX: previously a worker could only dispute an ACTIVE job
          (WorkerHomeScreen's list excludes completed/cancelled entirely) —
          once a job was marked completed there was no dispute path left,
          unlike the customer side which allows disputing a completed
          booking. Cancelled excluded (nothing to dispute — no work was
          done, mirrors the customer-side rule). */}
      {isCompleted && onDispute && <Button variant="danger" size="sm" onPress={() => onDispute(item)} style={styles.disputeBtn}>
          Have an Issue? Raise a Dispute
        </Button>}
    </Card>;
}

// PERFORMANCE: FlatList row (WorkerHistoryScreen) — skip re-render when
// props unchanged. No logic change.
export default React.memo(HistoryJobCard);
const createStyles = colors => StyleSheet.create({
  card: {
    marginBottom: spacing.sm
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  inlineText: {
    flexShrink: 1
  },
  line: {
    marginBottom: 2
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.surface.border
  },
  disputeBtn: {
    marginTop: spacing.sm
  }
});