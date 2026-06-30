import React, { useState } from 'react';
import {
  View, Text, StyleSheet, Modal, TouchableOpacity, ActivityIndicator,
} from 'react-native';
import { supabase } from '../lib/supabase';
import { handleSupabaseError } from '../utils/errors';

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
    const { data: updated, error } = await supabase
      .from('bookings')
      .update({ status: 'cancelled', description: 'DECLINE: ' + selectedReason })
      .eq('id', booking.id)
      .in('status', ['pending', 'accepted'])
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
              {selectedReason === r && <Text style={styles.checkmark}>✓</Text>}
            </TouchableOpacity>
          ))}

          <TouchableOpacity
            style={[styles.confirmBtn, !selectedReason && styles.confirmBtnDisabled]}
            onPress={confirmDecline}
            disabled={!selectedReason || loading}>
            {loading
              ? <ActivityIndicator color="#fff" />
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
