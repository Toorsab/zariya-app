import React, { useState } from 'react';
import {
  View, Text, StyleSheet, Modal, TouchableOpacity, ActivityIndicator,
} from 'react-native';
import { supabase } from '../lib/supabase';
import { handleSupabaseError } from '../utils/errors';

const CANCEL_REASONS = [
  'Worker nahi aaya',
  'Ghalat price tha',
  'Meri zaroorat nahi rahi',
  'Kuch aur',
];

export default function CancelBookingModal({ visible, onClose, booking, onCancelled }) {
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
      .update({ status: 'cancelled', cancellation_reason: reason })
      .eq('id', booking.id)
      .in('status', ['pending', 'accepted'])
      .select('id');
    setLoading(false);
    if (handleSupabaseError(error, 'Booking cancel karte waqt')) return;
    if (!updated || updated.length === 0) {
      handleSupabaseError(
        { message: 'Booking ab cancel nahi ho sakti — status pehle hi change ho chuka hai.' },
        'Cancel race condition'
      );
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
          <Text style={styles.title}>Booking Cancel Karna Chahte Hain?</Text>
          <Text style={styles.subtitle}>Wajah batayein</Text>

          {CANCEL_REASONS.map(r => (
            <TouchableOpacity
              key={r}
              style={[styles.reasonCard, reason === r && styles.reasonCardActive]}
              onPress={() => setReason(r)}>
              <Text style={[styles.reasonText, reason === r && styles.reasonTextActive]}>{r}</Text>
              {reason === r && <Text style={styles.checkmark}>✓</Text>}
            </TouchableOpacity>
          ))}

          <TouchableOpacity
            style={[styles.confirmBtn, !reason && styles.confirmBtnDisabled]}
            onPress={confirmCancel}
            disabled={!reason || loading}>
            {loading
              ? <ActivityIndicator color="#fff" />
              : <Text style={styles.confirmBtnText}>Confirm Cancel</Text>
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
  card: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 36 },
  title: { fontSize: 18, fontWeight: '800', color: '#1C1C2E', marginBottom: 4 },
  subtitle: { fontSize: 12, color: '#6B6980', marginBottom: 18 },
  reasonCard: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: '#F7F6F2', borderRadius: 12, padding: 13, marginBottom: 8,
    borderWidth: 1.5, borderColor: '#EEECEA',
  },
  reasonCardActive: { borderColor: '#EF4444', backgroundColor: '#FEE2E2' },
  reasonText: { fontSize: 13, color: '#1C1C2E' },
  reasonTextActive: { color: '#EF4444', fontWeight: '700' },
  checkmark: { color: '#EF4444', fontWeight: '800' },
  confirmBtn: { backgroundColor: '#EF4444', borderRadius: 14, padding: 16, alignItems: 'center', marginTop: 14 },
  confirmBtnDisabled: { opacity: 0.4 },
  confirmBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  dismissText: { color: '#A09DB0', fontSize: 13 },
});
