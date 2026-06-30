import React, { useState } from 'react';
import {
  View, Text, StyleSheet, Modal, TouchableOpacity,
  TextInput, ScrollView, Alert, ActivityIndicator, Image
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from '../lib/supabase';
import { handleSupabaseError, logSupabaseError } from '../utils/errors';

const REASONS = [
  'Kaam theek se nahi hua',
  'Worker nahi aaya',
  'Customer nahi mila',
  'Price ka jhagra',
  'Behavior ka masla',
  'Kuch aur',
];

export default function DisputeModal({ visible, onClose, booking, userId, userRole }) {
  const [reason, setReason] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [photoUri, setPhotoUri] = useState(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const reset = () => {
    setReason(''); setDescription(''); setSubmitted(false);
    setPhotoUri(null); setUploadingPhoto(false);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const pickPhoto = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission', 'Tasveer lagane ke liye photo library ki ijazat zaroori hai.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.7,
    });
    if (result.canceled || !result.assets?.length) return;
    setPhotoUri(result.assets[0].uri);
  };

  const removePhoto = () => setPhotoUri(null);

  const submitDispute = async () => {
    if (!reason) { Alert.alert('Error', 'Pehle reason select karein'); return; }
    setLoading(true);

    let photo_url = null;
    if (photoUri) {
      setUploadingPhoto(true);
      try {
        const response = await fetch(photoUri);
        const blob = await response.blob();
        const path = `${booking.id}/${Date.now()}.jpg`;
        const { error: uploadError } = await supabase.storage
          .from('disputes')
          .upload(path, blob, { contentType: 'image/jpeg' });
        if (uploadError) throw uploadError;
        // SECURITY FIX: disputes bucket is private — evidence photos can show
        // someone's home, property, or face. Store the storage PATH only,
        // not a permanent public URL. Admin panel generates a fresh signed
        // URL when displaying it (createSignedUrl), same pattern as CNIC docs.
        photo_url = path;
      } catch (e) {
        setUploadingPhoto(false);
        setLoading(false);
        handleSupabaseError({ message: e?.message || 'Tasveer upload nahi ho saki.' }, 'Dispute photo upload karte waqt');
        return;
      }
      setUploadingPhoto(false);
    }

    try {
      const { error } = await supabase.from('disputes').insert({
        booking_id: booking.id,
        raised_by: userId,
        raised_by_role: userRole,
        reason,
        description: description.trim(),
        status: 'open',
        photo_url,
      });
      if (error) throw error;
      setSubmitted(true);
    } catch (e) {
      logSupabaseError({ message: e?.message }, 'Dispute insert karte waqt');
      Alert.alert('Error', e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          {submitted ? (
            <View style={styles.successWrap}>
              <Text style={styles.successEmoji}>✅</Text>
              <Text style={styles.successTitle}>Dispute Submit Ho Gaya</Text>
              <Text style={styles.successDesc}>
                Hamari team review karegi aur jald hi aap se rabta karegi.
              </Text>
              <TouchableOpacity style={styles.closeBtn} onPress={handleClose}>
                <Text style={styles.closeBtnText}>Theek Hai</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <Text style={styles.title}>⚠️ Dispute Raise Karein</Text>
              <Text style={styles.subtitle}>Kya masla hai? Hum jald madad karein gay</Text>

              <ScrollView style={{ maxHeight: 280 }} showsVerticalScrollIndicator={false}>
                <Text style={styles.label}>Reason</Text>
                {REASONS.map(r => (
                  <TouchableOpacity
                    key={r}
                    style={[styles.reasonCard, reason === r && styles.reasonCardActive]}
                    onPress={() => setReason(r)}>
                    <Text style={[styles.reasonText, reason === r && styles.reasonTextActive]}>{r}</Text>
                    {reason === r && <Text style={styles.checkmark}>✓</Text>}
                  </TouchableOpacity>
                ))}

                <Text style={styles.label}>Tafseel Likhein (optional)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Mazeed detail likhein..."
                  value={description}
                  onChangeText={setDescription}
                  multiline
                  numberOfLines={3}
                  placeholderTextColor="#A09DB0"
                  textAlignVertical="top"
                />

                {photoUri ? (
                  <View style={styles.photoPreviewRow}>
                    <View style={styles.photoThumbWrap}>
                      <Image source={{ uri: photoUri }} style={styles.photoThumb} />
                      <TouchableOpacity style={styles.photoRemoveBtn} onPress={removePhoto}>
                        <Text style={styles.photoRemoveBtnText}>✕</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : (
                  <TouchableOpacity style={styles.photoAttachBtn} onPress={pickPhoto}>
                    <Text style={styles.photoAttachBtnText}>📷 Tasveer Lagayein (Optional)</Text>
                  </TouchableOpacity>
                )}
              </ScrollView>

              <TouchableOpacity style={styles.submitBtn} onPress={submitDispute} disabled={loading}>
                {loading
                  ? <ActivityIndicator color="#fff" />
                  : <Text style={styles.submitBtnText}>Dispute Submit Karein</Text>
                }
              </TouchableOpacity>
              <TouchableOpacity onPress={handleClose} style={{ alignItems: 'center', padding: 10 }}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
            </>
          )}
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
  label: { fontSize: 11, fontWeight: '700', color: '#6B6980', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8, marginTop: 4 },
  reasonCard: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#F7F6F2', borderRadius: 12, padding: 13, marginBottom: 8, borderWidth: 1.5, borderColor: '#EEECEA' },
  reasonCardActive: { borderColor: '#EF4444', backgroundColor: '#FEE2E2' },
  reasonText: { fontSize: 13, color: '#1C1C2E' },
  reasonTextActive: { color: '#EF4444', fontWeight: '700' },
  checkmark: { color: '#EF4444', fontWeight: '800' },
  input: { backgroundColor: '#F7F6F2', borderRadius: 12, padding: 13, fontSize: 13, color: '#1C1C2E', borderWidth: 1, borderColor: '#EEECEA', minHeight: 70, marginBottom: 8 },
  photoAttachBtn: {
    backgroundColor: '#F7F6F2', borderRadius: 12, padding: 13, alignItems: 'center',
    borderWidth: 1, borderColor: '#EEECEA', borderStyle: 'dashed', marginBottom: 8,
  },
  photoAttachBtnText: { color: '#6B6980', fontWeight: '600', fontSize: 13 },
  photoPreviewRow: { flexDirection: 'row', marginBottom: 8 },
  photoThumbWrap: { position: 'relative' },
  photoThumb: { width: 80, height: 80, borderRadius: 10, backgroundColor: '#EEECEA' },
  photoRemoveBtn: {
    position: 'absolute', top: -8, right: -8, width: 22, height: 22, borderRadius: 11,
    backgroundColor: '#EF4444', alignItems: 'center', justifyContent: 'center',
  },
  photoRemoveBtnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  submitBtn: { backgroundColor: '#EF4444', borderRadius: 14, padding: 16, alignItems: 'center', marginTop: 14 },
  submitBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  cancelText: { color: '#A09DB0', fontSize: 13 },
  successWrap: { alignItems: 'center', paddingVertical: 16 },
  successEmoji: { fontSize: 48, marginBottom: 12 },
  successTitle: { fontSize: 18, fontWeight: '800', color: '#1C1C2E', marginBottom: 8 },
  successDesc: { fontSize: 13, color: '#6B6980', textAlign: 'center', lineHeight: 20, marginBottom: 20 },
  closeBtn: { backgroundColor: '#F5A623', borderRadius: 12, paddingHorizontal: 28, paddingVertical: 12 },
  closeBtnText: { color: '#fff', fontWeight: '700' },
});
