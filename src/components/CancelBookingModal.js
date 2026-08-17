import React, { useState } from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity, ActivityIndicator } from 'react-native';
import { supabase } from '../lib/supabase';
import { handleSupabaseError } from '../utils/errors';
import Icon from './ui/Icon';
import { spacing, radii } from '../theme/tokens';
import { useTheme } from "../theme/ThemeContext";
import { CANCELLABLE_STATUSES } from '../lib/bookingStatuses';
const CANCEL_REASONS = ['Worker did not show up', 'Price was wrong', 'No longer needed', 'Other'];
export default function CancelBookingModal({
  visible,
  onClose,
  booking,
  onCancelled
}) {
  const {
    colors
  } = useTheme();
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
    const {
      data: updated,
      error
    } = await supabase.from('bookings').update({
      status: 'cancelled',
      cancellation_reason: reason
    }).eq('id', booking.id).in('status', CANCELLABLE_STATUSES).select('id');
    setLoading(false);
    if (handleSupabaseError(error, 'Booking cancel karte waqt')) return;
    if (!updated || updated.length === 0) {
      handleSupabaseError({
        message: 'This booking can no longer be cancelled — its status has already changed.'
      }, 'Cancel race condition');
      onClose();
      return;
    }
    reset();
    onCancelled?.();
    onClose();
  };
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>Cancel This Booking?</Text>
          <Text style={styles.subtitle}>Please tell us why</Text>

          {CANCEL_REASONS.map(r => <TouchableOpacity key={r} style={[styles.reasonCard, reason === r && styles.reasonCardActive]} onPress={() => setReason(r)}>
              <Text style={[styles.reasonText, reason === r && styles.reasonTextActive]}>{r}</Text>
              {reason === r && <Icon name="check" size="sm" color="default" />}
            </TouchableOpacity>)}

          <TouchableOpacity style={[styles.confirmBtn, !reason && styles.confirmBtnDisabled]} onPress={confirmCancel} disabled={!reason || loading}>
            {loading ? <ActivityIndicator color={colors.text.inverse} /> : <Text style={styles.confirmBtnText}>Confirm Cancel</Text>}
          </TouchableOpacity>
          <TouchableOpacity onPress={handleClose} style={{
          alignItems: 'center',
          padding: 10
        }}>
            <Text style={styles.dismissText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>;
}
const createStyles = colors => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end'
  },
  card: {
    backgroundColor: colors.surface.card,
    borderTopLeftRadius: radii.xl + 4,
    borderTopRightRadius: radii.xl + 4,
    padding: spacing.xxl,
    paddingBottom: 36
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.text.primary,
    marginBottom: spacing.xs
  },
  subtitle: {
    fontSize: 12,
    color: colors.text.secondary,
    marginBottom: spacing.xl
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
    borderColor: colors.surface.border
  },
  reasonCardActive: {
    borderColor: colors.semantic.danger,
    backgroundColor: colors.semantic.dangerLight
  },
  reasonText: {
    fontSize: 13,
    color: colors.text.primary
  },
  reasonTextActive: {
    color: colors.semantic.danger,
    fontWeight: '700'
  },
  checkmark: {
    color: colors.semantic.danger,
    fontWeight: '800'
  },
  confirmBtn: {
    backgroundColor: colors.semantic.danger,
    borderRadius: radii.lg,
    padding: spacing.xl,
    alignItems: 'center',
    marginTop: spacing.lg
  },
  confirmBtnDisabled: {
    opacity: 0.4
  },
  confirmBtnText: {
    color: colors.text.inverse,
    fontWeight: '700',
    fontSize: 15
  },
  dismissText: {
    color: colors.text.muted,
    fontSize: 13
  }
});