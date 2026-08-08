import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text, Card, Badge, Button } from '../ui';
import { colors, spacing } from '../../theme/tokens';

// Usage: <HistoryJobCard item={item} onDispute={(item) => ...} />
function HistoryJobCard({ item, onDispute }) {
  const commissionPct = item.price > 0
    ? Math.round(((item.commission_amount || 0) / item.price) * 100)
    : 0;
  const isCompleted = item.status === 'completed';

  return (
    <Card style={styles.card}>
      <View style={styles.row}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{item.customer?.name?.[0]?.toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong">{item.customer?.name}</Text>
          {item.sub_service_name ? (
            <Text variant="caption" color="secondary" style={styles.line}>🔧 {item.sub_service_name}</Text>
          ) : null}
          <Text variant="caption" color="secondary" style={styles.line}>📍 {item.address}</Text>
          {isCompleted && item.worker_earning > 0 && (
            <>
              <Text variant="caption" style={[styles.line, { color: colors.semantic.success, fontWeight: '700' }]}>
                💰 Rs. {item.worker_earning} mila
              </Text>
              {item.commission_amount > 0 && (
                <Text variant="caption" color="muted" style={styles.line}>
                  Platform: Rs. {item.commission_amount} ({commissionPct}%)
                </Text>
              )}
            </>
          )}
          <Text variant="caption" color="muted">
            {new Date(item.created_at).toLocaleDateString('en-PK', {
              day: 'numeric', month: 'short', year: 'numeric',
            })}
          </Text>
        </View>
        <Badge variant={isCompleted ? 'success' : 'danger'}>
          {isCompleted ? '✔ Done' : '✗ Cancel'}
        </Badge>
      </View>
      {item.rating > 0 && (
        <View style={styles.ratingRow}>
          <Text variant="caption" style={{ color: colors.brand.default, fontWeight: '600' }}>
            Customer rating: {'★'.repeat(item.rating)}{'☆'.repeat(5 - item.rating)}
          </Text>
        </View>
      )}
      {/* GAP FIX: previously a worker could only dispute an ACTIVE job
          (WorkerHomeScreen's list excludes completed/cancelled entirely) —
          once a job was marked completed there was no dispute path left,
          unlike the customer side which allows disputing a completed
          booking. Cancelled excluded (nothing to dispute — no work was
          done, mirrors the customer-side rule). */}
      {isCompleted && onDispute && (
        <Button
          variant="danger"
          size="sm"
          onPress={() => onDispute(item)}
          style={styles.disputeBtn}
        >
          ⚠️ Masla Hai? Dispute Raise Karein
        </Button>
      )}
    </Card>
  );
}

// PERFORMANCE: FlatList row (WorkerHistoryScreen) — skip re-render when
// props unchanged. No logic change.
export default React.memo(HistoryJobCard);

const styles = StyleSheet.create({
  card: { marginBottom: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  avatar: {
    width: 42, height: 42, borderRadius: 21, backgroundColor: colors.text.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { color: colors.text.inverse, fontWeight: '800', fontSize: 16 },
  line: { marginBottom: 2 },
  ratingRow: { marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.surface.border },
  disputeBtn: { marginTop: spacing.sm },
});
