import React, { useState } from 'react';
import {
  View, Text, StyleSheet, Modal, TouchableOpacity, ActivityIndicator,
} from 'react-native';
import { supabase } from '../lib/supabase';
import { handleSupabaseError } from '../utils/errors';
import { colors, spacing, radii } from '../theme/tokens';
import { CANCELLABLE_STATUSES } from '../lib/bookingStatuses';
import Icon from './ui/Icon';

const DECLINE_REASONS = [
  'Mujhse door hai',
  'Main busy hoon',
  'Yeh kaam mujhe nahi aata',
  'Koi aur wajah',
];

export default function DeclineReasonModal({ visible, onClose, booking, onDeclined }) {
  const [selectedReason, setSelectedReason] = useState(null);
  const [loading, setLoading] = useState(false);

  const reset = () => setSelectedReason(null);

  const handleClose = () => {
    reset();
    onClose();
  };

  const confirmDecline = async () => {
    if (!selectedReason || !booking?.id) return;
    setLoading(true);
    // BUG FIX: this used to overwrite `description` entirely with
    // "DECLINE: <reason>", destroying whatever the customer originally
    // wrote (address notes, job details, etc.) with no way to recover it.
    // Append the decline note to the existing description instead —
    // matches what CancelBookingModal does with cancellation_reason
    // (a separate note, original content preserved).
    const existingDescription = (booking.description || '').trim();
    const newDescription = existingDescription
      ? `${existingDescription}\n[DECLINE: ${selectedReason}]`
      : `[DECLINE: ${selectedReason}]`;
    const { data: updated, error } = await supabase
      .from('bookings')
      .update({ status: 'cancelled', description: newDescription })
      .eq('id', booking.id)
      .in('status', CANCELLABLE_STATUSES)
      .select('id');
    setLoading(false);
    if (handleSupabaseError(error, 'Booking decline karte waqt')) return;
    if (!updated || updated.length === 0) {
      handleSupabaseError(
        { message: 'Booking ab decline nahi ho sakti — status pehle hi change ho chuka hai.' },
        'Decline race condition'
      );
      onClose();
      return;
    }
    reset();
    onDeclined?.();
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>Kaam Inkaar Karna Chahte Hain?</Text>
          <Text style={styles.subtitle}>Wajah batayein</Text>

          {DECLINE_REASONS.map(r => (
            <TouchableOpacity
              key={r}
              style={[styles.reasonCard, selectedReason === r && styles.reasonCardActive]}
              onPress={() => setSelectedReason(r)}>
              <Text style={[styles.reasonText, selectedReason === r && styles.reasonTextActive]}>{r}</Text>
              {selectedReason === r && <Icon name="check" size="sm" color="default" />}
            </TouchableOpacity>
          ))}

          <TouchableOpacity
            style={[styles.confirmBtn, !selectedReason && styles.confirmBtnDisabled]}
            onPress={confirmDecline}
            disabled={!selectedReason || loading}>
            {loading
              ? <ActivityIndicator color={colors.text.inverse} />
              : <Text style={styles.confirmBtnText}>Confirm Karein</Text>
            }
          </TouchableOpacity>
          <TouchableOpacity onPress={handleClose} style={{ alignItems: 'center', padding: 10 }}>
            <Text style={styles.dismissText}>Wapas Jao</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  card: { backgroundColor: colors.surface.card, borderTopLeftRadius: radii.xl + 4, borderTopRightRadius: radii.xl + 4, padding: spacing.xxl, paddingBottom: 36 },
  title: { fontSize: 18, fontWeight: '800', color: colors.text.primary, marginBottom: spacing.xs },
  subtitle: { fontSize: 12, color: colors.text.secondary, marginBottom: spacing.xl },
  reasonCard: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: colors.surface.background, borderRadius: radii.md, padding: 13, marginBottom: spacing.sm,
    borderWidth: 1.5, borderColor: colors.surface.border,
  },
  reasonCardActive: { borderColor: colors.semantic.danger, backgroundColor: colors.semantic.dangerLight },
  reasonText: { fontSize: 13, color: colors.text.primary },
  reasonTextActive: { color: colors.semantic.danger, fontWeight: '700' },
  checkmark: { color: colors.semantic.danger, fontWeight: '800' },
  confirmBtn: { backgroundColor: colors.semantic.danger, borderRadius: radii.lg, padding: spacing.xl, alignItems: 'center', marginTop: spacing.lg },
  confirmBtnDisabled: { opacity: 0.4 },
  confirmBtnText: { color: colors.text.inverse, fontWeight: '700', fontSize: 15 },
  dismissText: { color: colors.text.muted, fontSize: 13 },
});
