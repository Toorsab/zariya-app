import React, { useState } from 'react';
import { View, StyleSheet, Modal, TouchableOpacity, ActivityIndicator } from 'react-native';
import { supabase } from '../../lib/supabase';
import { handleSupabaseError } from '../../utils/errors';
import { Text } from '../ui';
import Icon from '../ui/Icon';
import { spacing, radii } from '../../theme/tokens';
import { useTheme } from '../../theme/ThemeContext';
import { WORKER_CANCELLABLE_STATUSES } from '../../lib/bookingStatuses';

// Missing-feature fix: workers previously had no way to back out of an
// ACCEPTED job — the only buttons on WorkerActiveJobScreen advanced the
// job forward (On My Way / Arrived / Start Job / Job Complete) or opened a
// Dispute (for problems mid-job, not a reason to end it early). Real-world
// operational risk (a genuine emergency, the address being wrong/unreachable,
// vehicle trouble, etc.) needed a real cancel path — this modal + the
// "Cancel Job" action wired into WorkerActiveJobScreen is that path.
//
// Mirrors CancelBookingModal (the customer-side equivalent) in shape and
// backend call — same `bookings` table, same cancellation_reason column
// (already writable by a worker per trg_restrict_booking_update_fields,
// which only blocks worker_id/customer_id/price/address/rating fields for
// the assigned worker, not status or cancellation_reason), same terminal
// 'cancelled' status already allowed from any non-terminal state by
// trg_validate_booking_status_transition. No new migration needed.
//
// Reasons are prefixed "Worker: " so support/admin can tell at a glance
// which side initiated the cancellation — same convention
// DeclineReasonModal uses (a "[DECLINE: ...]" tag) for the equivalent
// pre-acceptance case.
const WORKER_CANCEL_REASONS = [
  'Emergency — can\'t make it',
  'Address is wrong or unreachable',
  'Vehicle or tools issue',
  'Customer unreachable',
  'Other',
];

export default function WorkerCancelJobModal({
  visible,
  onClose,
  booking,
  onCancelled,
}) {
  const { colors } = useTheme();
  const styles = createStyles(colors);
  const [reason, setReason] = useState(null);
  const [loading, setLoading] = useState(false);

  const reset = () => setReason(null);
  const handleClose = () => {
    reset();
    onClose();
  };

  const confirmCancel = async () => {
    if (!reason || !booking?.id) return;
    setLoading(true);
    const { data: updated, error } = await supabase
      .from('bookings')
      .update({
        status: 'cancelled',
        cancellation_reason: `Worker: ${reason}`,
      })
      .eq('id', booking.id)
      .in('status', WORKER_CANCELLABLE_STATUSES)
      .select('id');
    setLoading(false);
    if (handleSupabaseError(error, 'Job cancel karte waqt')) return;
    if (!updated || updated.length === 0) {
      handleSupabaseError({
        message: 'Yeh job ab cancel nahi ho sakti — status pehle hi badal chuka hai.',
      }, 'Worker cancel race condition');
      onClose();
      return;
    }
    reset();
    onCancelled?.();
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>Cancel This Job?</Text>
          <Text style={styles.subtitle}>
            Customer ko turant notify kar diya jayega. Please batayein aap kyun cancel kar rahe hain.
          </Text>

          {WORKER_CANCEL_REASONS.map((r) => (
            <TouchableOpacity
              key={r}
              style={[styles.reasonCard, reason === r && styles.reasonCardActive]}
              onPress={() => setReason(r)}
            >
              <Text style={[styles.reasonText, reason === r && styles.reasonTextActive]}>{r}</Text>
              {reason === r && <Icon name="check" size="sm" color="default" />}
            </TouchableOpacity>
          ))}

          <TouchableOpacity
            style={[styles.confirmBtn, !reason && styles.confirmBtnDisabled]}
            onPress={confirmCancel}
            disabled={!reason || loading}
          >
            {loading ? (
              <ActivityIndicator color={colors.text.inverse} />
            ) : (
              <Text style={styles.confirmBtnText}>Confirm Cancel</Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity onPress={handleClose} style={styles.dismissBtn}>
            <Text style={styles.dismissText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (colors) => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  card: {
    backgroundColor: colors.surface.card,
    borderTopLeftRadius: radii.xl + 4,
    borderTopRightRadius: radii.xl + 4,
    padding: spacing.xxl,
    paddingBottom: 36,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.text.primary,
    marginBottom: spacing.xs,
  },
  subtitle: {
    fontSize: 12,
    color: colors.text.secondary,
    marginBottom: spacing.xl,
    lineHeight: 18,
  },
  reasonCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.surface.background,
    borderRadius: radii.md,
    padding: 13,
    marginBottom: spacing.sm,
    borderWidth: 1.5,
    borderColor: colors.surface.border,
  },
  reasonCardActive: {
    borderColor: colors.semantic.danger,
    backgroundColor: colors.semantic.dangerLight,
  },
  reasonText: {
    fontSize: 13,
    color: colors.text.primary,
  },
  reasonTextActive: {
    color: colors.semantic.danger,
    fontWeight: '700',
  },
  confirmBtn: {
    backgroundColor: colors.semantic.danger,
    borderRadius: radii.lg,
    padding: spacing.xl,
    alignItems: 'center',
    marginTop: spacing.lg,
  },
  confirmBtnDisabled: {
    opacity: 0.4,
  },
  confirmBtnText: {
    color: colors.text.inverse,
    fontWeight: '700',
    fontSize: 15,
  },
  dismissBtn: {
    alignItems: 'center',
    padding: 10,
  },
  dismissText: {
    color: colors.text.muted,
    fontSize: 13,
  },
});
