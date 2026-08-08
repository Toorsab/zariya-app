import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text } from '../ui';
import { colors, spacing, radii } from '../../theme/tokens';
import { isChatActive } from '../../lib/chat';

export const STATUS_CONFIG = {
  pending:     { label: 'Request Bheji Gayi', color: colors.brand.default, bg: colors.brand.light, icon: '⏳' },
  accepted:    { label: 'Accept Ho Gayi',      color: colors.semantic.info, bg: colors.semantic.infoLight, icon: '✅' },
  on_the_way:  { label: 'Worker Aa Raha Hai',  color: colors.semantic.warning, bg: colors.semantic.warningLight, icon: '🚗' },
  arrived:     { label: 'Worker Pahunch Gaya', color: colors.semantic.purple, bg: colors.semantic.purpleLight, icon: '📍' },
  in_progress: { label: 'Kaam Ho Raha Hai',    color: colors.semantic.info, bg: colors.semantic.infoLight, icon: '🔧' },
  completed:   { label: 'Mukammal',            color: colors.semantic.success, bg: colors.semantic.successLight, icon: '🎉' },
  cancelled:   { label: 'Cancel Ho Gaya',      color: colors.semantic.danger, bg: colors.semantic.dangerLight, icon: '❌' },
  // WORKER MATCHING REDESIGN: terminal state when the batch cron exhausts
  // every candidate worker and none accepted.
  unmatched:   { label: 'Koi Worker Nahi Mila', color: colors.semantic.danger, bg: colors.semantic.dangerLight, icon: '😔' },
};

export const STATUS_STEPS = ['pending', 'accepted', 'on_the_way', 'arrived', 'in_progress', 'completed'];

// Extracted 1:1 from CustomerBookingsScreen.js's renderItem — same fields,
// same conditions, same copy. Nothing about *when* elements show or what
// they do has changed; only how it's composed and styled.
function BookingCard({
  item,
  isExpanded,
  svcMeta,
  needsRating,
  unreadCount,
  isReported,
  onToggle,
  onChatPress,
  onCancelPress,
  onRatePress,
  onDisputePress,
  onReportPress,
}) {
  const st = STATUS_CONFIG[item.status] || STATUS_CONFIG.pending;
  const currentIdx = STATUS_STEPS.indexOf(item.status);

  // BUG FIX: was `!item.description.startsWith('DECLINE:')`, but
  // DeclineReasonModal.js actually writes "[DECLINE: <reason>]" (bracketed,
  // appended after any existing text with "\n") — never a bare "DECLINE:"
  // prefix. So this check never matched, and a worker's decline note could
  // leak into the customer's service-label fallback verbatim. Strip the
  // note (rather than just detecting it) so the customer's own original
  // description, if any, still shows.
  const cleanDescription = (item.description || '')
    .replace(/\n?\[DECLINE:[^\]]*\]\s*$/i, '')
    .trim();

  const serviceLabel = item.sub_service_name || cleanDescription;

  return (
    <View style={styles.card}>
      <TouchableOpacity style={styles.collapsed} onPress={onToggle} activeOpacity={0.7}>
        <View style={styles.collapsedLeft}>
          <View style={[styles.svcIconWrap, { backgroundColor: svcMeta.color || colors.brand.light }]}>
            <Text style={styles.svcIcon}>{svcMeta.icon}</Text>
          </View>
          <View style={styles.collapsedMeta}>
            <Text style={styles.collapsedServiceName} numberOfLines={1}>
              {item.service_type?.replace(/_/g, ' ').toUpperCase()}
            </Text>
            {item.worker?.name ? (
              <Text style={styles.collapsedWorkerName} numberOfLines={1}>👷 {item.worker.name}</Text>
            ) : null}
            <View style={styles.collapsedSubRow}>
              <Text style={styles.collapsedDate}>
                {new Date(item.created_at).toLocaleDateString('en-PK', {
                  day: 'numeric', month: 'short', year: 'numeric',
                })}
              </Text>
              {item.price > 0 && <Text style={styles.collapsedPrice}>Rs. {item.price}</Text>}
            </View>
          </View>
        </View>

        <View style={styles.collapsedRight}>
          <View style={[styles.statusBadge, { backgroundColor: st.bg }]}>
            <Text style={[styles.statusText, { color: st.color }]}>{st.icon} {st.label}</Text>
          </View>
          <Text style={[styles.chevron, isExpanded && styles.chevronExpanded]}>▼</Text>
        </View>
      </TouchableOpacity>

      {isExpanded && (
        <View style={styles.expanded}>
          <View style={styles.divider} />

          {serviceLabel ? (
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>🔧 Kaam:</Text>
              <Text style={styles.detailValue}>{serviceLabel}</Text>
            </View>
          ) : null}
          {item.price > 0 && (
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>💰 Price:</Text>
              <Text style={[styles.detailValue, styles.priceValue]}>Rs. {item.price}</Text>
            </View>
          )}

          {item.worker && (
            <View style={styles.workerRow}>
              <View style={styles.miniAvatar}>
                <Text style={styles.miniAvatarText}>{item.worker.name?.[0]?.toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.workerName}>{item.worker.name}</Text>
                <Text style={styles.workerContactHint}>Chat / Call se rabta karein</Text>
              </View>
            </View>
          )}

          <Text style={styles.address}>📍 {item.address}</Text>

          <View style={styles.progressWrap}>
            {STATUS_STEPS.map((s, i) => (
              <View key={s} style={styles.progressStep}>
                <View style={[styles.progressDot, i <= currentIdx && styles.progressDotActive]} />
                {i < STATUS_STEPS.length - 1 && (
                  <View style={[styles.progressLine, i < currentIdx && styles.progressLineActive]} />
                )}
              </View>
            ))}
          </View>

          {isChatActive(item.status) && item.worker_id && (
            <TouchableOpacity style={styles.chatBtn} onPress={onChatPress}>
              <Text style={styles.chatBtnText}>💬 Chat Karein</Text>
              {unreadCount > 0 && (
                <View style={styles.unreadBadge}>
                  <Text style={styles.unreadBadgeText}>{unreadCount}</Text>
                </View>
              )}
            </TouchableOpacity>
          )}

          {(item.status === 'pending' || item.status === 'accepted') && (
            <TouchableOpacity style={styles.cancelBtn} onPress={onCancelPress}>
              <Text style={styles.cancelBtnText}>✕ Cancel Karein</Text>
            </TouchableOpacity>
          )}

          {needsRating && (
            <TouchableOpacity style={styles.rateBtn} onPress={onRatePress}>
              <Text style={styles.rateBtnText}>⭐ Rating Dein</Text>
            </TouchableOpacity>
          )}

          {item.rating > 0 && (
            <View style={styles.ratedRow}>
              <Text style={styles.ratedText}>
                {'★'.repeat(item.rating)}{'☆'.repeat(5 - item.rating)} Aapne {item.rating}/5 diya
              </Text>
            </View>
          )}

          {/* GAP FIX: previously showed for any non-cancelled status,
              including 'pending' (and 'unmatched') — bookings with no
              worker_id assigned, which made "raise a dispute" meaningless
              (dispute against whom?). Gated on a worker actually being
              assigned instead of enumerating statuses, so it stays correct
              if a new no-worker status is added later. */}
          {item.status !== 'cancelled' && !!item.worker_id && (
            <TouchableOpacity style={styles.disputeBtn} onPress={onDisputePress}>
              <Text style={styles.disputeBtnText}>⚠️ Masla Hai? Dispute Raise Karein</Text>
            </TouchableOpacity>
          )}

          {item.status === 'completed' && !isReported && (
            <TouchableOpacity style={styles.reportBtn} onPress={onReportPress}>
              <Text style={styles.reportBtnText}>⚑ Report Karein</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
}

// PERFORMANCE: wrapped in React.memo — this is a FlatList row component
// (CustomerBookingsScreen), so skipping re-render when its own props are
// shallow-equal avoids re-rendering every visible booking card whenever
// unrelated screen state changes. No change to the component's own logic.
export default React.memo(BookingCard);

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface.card, borderRadius: radii.xl, marginBottom: spacing.md, overflow: 'hidden',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 2,
  },
  collapsed: { flexDirection: 'row', alignItems: 'center', padding: spacing.md, gap: spacing.md },
  collapsedLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  svcIconWrap: { width: 40, height: 40, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  svcIcon: { fontSize: 18 },
  collapsedMeta: { flex: 1 },
  collapsedServiceName: { fontSize: 13, fontWeight: '800', color: colors.text.primary },
  collapsedWorkerName: { fontSize: 12, color: colors.text.secondary, marginTop: 2 },
  collapsedSubRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: 3 },
  collapsedDate: { fontSize: 11, color: colors.text.muted },
  collapsedPrice: { fontSize: 12, fontWeight: '700', color: colors.brand.dark },
  collapsedRight: { alignItems: 'flex-end', gap: spacing.sm },
  statusBadge: { borderRadius: radii.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  statusText: { fontSize: 11, fontWeight: '800' },
  chevron: { color: colors.text.muted, fontSize: 12, fontWeight: '700' },
  chevronExpanded: { transform: [{ rotate: '180deg' }] },

  expanded: { paddingHorizontal: spacing.md, paddingBottom: spacing.md },
  divider: { height: 1, backgroundColor: colors.surface.border, marginBottom: spacing.md },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.sm },
  detailLabel: { fontSize: 13, color: colors.text.secondary },
  detailValue: { fontSize: 13, color: colors.text.primary, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  priceValue: { color: colors.brand.dark, fontWeight: '800' },
  workerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.xs, marginBottom: spacing.md },
  miniAvatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.text.primary, alignItems: 'center', justifyContent: 'center' },
  miniAvatarText: { color: colors.text.inverse, fontWeight: '800', fontSize: 13 },
  workerName: { fontSize: 13, fontWeight: '700', color: colors.text.primary },
  workerContactHint: { fontSize: 11, color: colors.text.muted },
  address: { fontSize: 13, color: colors.text.secondary, marginBottom: spacing.md },

  progressWrap: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.lg },
  progressStep: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  progressDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.surface.border },
  progressDotActive: { backgroundColor: colors.semantic.success },
  progressLine: { flex: 1, height: 2, backgroundColor: colors.surface.border },
  progressLineActive: { backgroundColor: colors.semantic.success },

  chatBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface.dark,
    borderRadius: radii.md, padding: 11, marginBottom: spacing.sm,
  },
  chatBtnText: { color: colors.text.inverse, fontSize: 13, fontWeight: '700' },
  unreadBadge: { minWidth: 20, height: 20, borderRadius: 10, backgroundColor: colors.semantic.danger, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, marginLeft: spacing.sm },
  unreadBadgeText: { color: colors.text.inverse, fontSize: 11, fontWeight: '800' },
  cancelBtn: { backgroundColor: colors.semantic.dangerLight, borderRadius: radii.md, padding: 11, alignItems: 'center', marginBottom: spacing.sm, borderWidth: 1, borderColor: colors.semantic.danger },
  cancelBtnText: { color: colors.semantic.danger, fontSize: 13, fontWeight: '700' },
  rateBtn: { backgroundColor: colors.brand.light, borderRadius: radii.md, padding: 11, alignItems: 'center', marginBottom: spacing.sm, borderWidth: 1, borderColor: colors.brand.default },
  rateBtnText: { color: colors.brand.dark, fontSize: 13, fontWeight: '700' },
  ratedRow: { backgroundColor: colors.surface.cardAlt, borderRadius: radii.md, padding: spacing.md, alignItems: 'center', marginBottom: spacing.sm },
  ratedText: { fontSize: 13, color: colors.text.secondary, fontWeight: '600' },
  disputeBtn: { backgroundColor: colors.semantic.dangerLight, borderRadius: radii.md, padding: 11, alignItems: 'center', marginBottom: spacing.sm },
  disputeBtnText: { color: colors.semantic.danger, fontSize: 12, fontWeight: '700' },
  reportBtn: { alignItems: 'center', padding: spacing.sm },
  reportBtnText: { color: colors.text.muted, fontSize: 12, fontWeight: '700' },
});
