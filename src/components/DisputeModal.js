import React, { useState } from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity, TextInput, ScrollView, Alert, ActivityIndicator, Image } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from '../lib/supabase';
import { handleSupabaseError, logSupabaseError, getUserFriendlyMessage } from '../utils/errors';
import { compressWithPreset } from '../utils/imageCompression';
import Icon from './ui/Icon';
import { spacing, radii } from '../theme/tokens';
import { useTheme } from "../theme/ThemeContext";
// BUG FIX (#Issuevii — customer dispute options): this list used to be
// one shared array for both roles, which put reasons about the OTHER
// party's own dispute on their own menu — a customer raising a dispute
// could pick "Customer not found" (that's a worker reporting the
// customer), and a worker could pick "Worker did not show up" (that's a
// customer reporting the worker). Split by role so each side only sees
// reasons that make sense for a dispute they'd actually be raising.
const CUSTOMER_REASONS = ['Work was not done properly', 'Worker did not show up', 'Price dispute', 'Behavior issue', 'Other'];
const WORKER_REASONS = ['Work was not done properly', 'Customer not found', 'Price dispute', 'Behavior issue', 'Other'];
export default function DisputeModal({
  visible,
  onClose,
  booking,
  userId,
  userRole
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  const [reason, setReason] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [photoUri, setPhotoUri] = useState(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const REASONS = userRole === 'worker' ? WORKER_REASONS : CUSTOMER_REASONS;
  const reset = () => {
    setReason('');
    setDescription('');
    setSubmitted(false);
    setPhotoUri(null);
    setUploadingPhoto(false);
  };
  const handleClose = () => {
    reset();
    onClose();
  };
  const pickPhoto = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission', 'Photo library access is required to attach a photo.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.7
    });
    if (result.canceled || !result.assets?.length) return;
    setPhotoUri(result.assets[0].uri);
  };
  const removePhoto = () => setPhotoUri(null);
  const submitDispute = async () => {
    if (!reason) {
      Alert.alert('Error', 'Please select a reason first');
      return;
    }
    setLoading(true);
    let photo_url = null;
    if (photoUri) {
      setUploadingPhoto(true);
      try {
        // Compress before upload
        const {
          uri: compressedUri
        } = await compressWithPreset(photoUri, 'dispute');
        const response = await fetch(compressedUri);
        const arrayBuffer = await response.arrayBuffer();
        const path = `${booking.id}/${Date.now()}.webp`;
        const {
          error: uploadError
        } = await supabase.storage.from('disputes').upload(path, arrayBuffer, {
          contentType: 'image/webp'
        });
        if (uploadError) throw uploadError;
        // SECURITY FIX: disputes bucket is private — evidence photos can show
        // someone's home, property, or face. Store the storage PATH only,
        // not a permanent public URL. Admin panel generates a fresh signed
        // URL when displaying it (createSignedUrl), same pattern as CNIC docs.
        photo_url = path;
      } catch (e) {
        setUploadingPhoto(false);
        setLoading(false);
        handleSupabaseError({
          message: e?.message || 'Could not upload photo.'
        }, 'Dispute photo upload karte waqt');
        return;
      }
      setUploadingPhoto(false);
    }
    try {
      const {
        error
      } = await supabase.from('disputes').insert({
        booking_id: booking.id,
        raised_by: userId,
        raised_by_role: userRole,
        reason,
        description: description.trim(),
        status: 'open',
        photo_url
      });
      if (error) throw error;
      setSubmitted(true);
    } catch (e) {
      logSupabaseError({
        message: e?.message
      }, 'Dispute insert karte waqt');
      Alert.alert('Error', getUserFriendlyMessage(e));
    } finally {
      setLoading(false);
    }
  };
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          {submitted ? <View style={styles.successWrap}>
              <View style={styles.successIconWrap}>
                <Icon name="check" size="lg" color="inverse" />
              </View>
              <Text style={styles.successTitle}>Dispute Submitted</Text>
              <Text style={styles.successDesc}>
                Our team will review it and get in touch with you soon.
              </Text>
              <TouchableOpacity style={styles.closeBtn} onPress={handleClose}>
                <Text style={styles.closeBtnText}>OK</Text>
              </TouchableOpacity>
            </View> : <>
              <View style={styles.titleRow}>
                <Icon name="alert-triangle" size="sm" color="danger" />
                <Text style={styles.title}> Raise a Dispute</Text>
              </View>
              <Text style={styles.subtitle}>What's the issue? We'll help you soon</Text>

              <ScrollView style={{
            maxHeight: 280
          }} showsVerticalScrollIndicator={false}>
                <Text style={styles.label}>Reason</Text>
                {REASONS.map(r => <TouchableOpacity key={r} style={[styles.reasonCard, reason === r && styles.reasonCardActive]} onPress={() => setReason(r)}>
                    <Text style={[styles.reasonText, reason === r && styles.reasonTextActive]}>{r}</Text>
                    {reason === r && <Icon name="check" size="sm" color="danger" />}
                  </TouchableOpacity>)}

                <Text style={styles.label}>Add Details (optional)</Text>
                <TextInput style={styles.input} placeholder="Add more details..." value={description} onChangeText={setDescription} multiline numberOfLines={3} placeholderTextColor={colors.text.muted} textAlignVertical="top" />

                {photoUri ? <View style={styles.photoPreviewRow}>
                    <View style={styles.photoThumbWrap}>
                      <Image source={{
                  uri: photoUri
                }} style={styles.photoThumb} />
                      <TouchableOpacity style={styles.photoRemoveBtn} onPress={removePhoto}>
                        <Icon name="x" size="xs" color="inverse" />
                      </TouchableOpacity>
                    </View>
                  </View> : <TouchableOpacity style={styles.photoAttachBtn} onPress={pickPhoto}>
                    <Icon name="camera" size="sm" color="secondary" />
                    <Text style={styles.photoAttachBtnText}> Attach Photo (Optional)</Text>
                  </TouchableOpacity>}
              </ScrollView>

              <TouchableOpacity style={styles.submitBtn} onPress={submitDispute} disabled={loading}>
                {loading ? <ActivityIndicator color={colors.text.inverse} /> : <Text style={styles.submitBtnText}>Submit Dispute</Text>}
              </TouchableOpacity>
              <TouchableOpacity onPress={handleClose} style={{
            alignItems: 'center',
            padding: 10
          }}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
            </>}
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
    color: colors.text.primary
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.xs
  },
  subtitle: {
    fontSize: 12,
    color: colors.text.secondary,
    marginBottom: spacing.xl
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing.sm,
    marginTop: spacing.xs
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
  input: {
    backgroundColor: colors.surface.background,
    borderRadius: radii.md,
    padding: 13,
    fontSize: 13,
    color: colors.text.primary,
    borderWidth: 1,
    borderColor: colors.surface.border,
    minHeight: 70,
    marginBottom: spacing.sm
  },
  photoAttachBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface.background,
    borderRadius: radii.md,
    padding: 13,
    borderWidth: 1,
    borderColor: colors.surface.border,
    borderStyle: 'dashed',
    marginBottom: spacing.sm
  },
  photoAttachBtnText: {
    color: colors.text.secondary,
    fontWeight: '600',
    fontSize: 13
  },
  photoPreviewRow: {
    flexDirection: 'row',
    marginBottom: spacing.sm
  },
  photoThumbWrap: {
    position: 'relative'
  },
  photoThumb: {
    width: 80,
    height: 80,
    borderRadius: radii.sm + 4,
    backgroundColor: colors.surface.border
  },
  photoRemoveBtn: {
    position: 'absolute',
    top: -8,
    right: -8,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.semantic.danger,
    alignItems: 'center',
    justifyContent: 'center'
  },
  photoRemoveBtnText: {
    color: colors.text.inverse,
    fontSize: 12,
    fontWeight: '800'
  },
  submitBtn: {
    backgroundColor: colors.semantic.danger,
    borderRadius: radii.lg,
    padding: spacing.xl,
    alignItems: 'center',
    marginTop: spacing.lg
  },
  submitBtnText: {
    color: colors.text.inverse,
    fontWeight: '700',
    fontSize: 15
  },
  cancelText: {
    color: colors.text.muted,
    fontSize: 13
  },
  successWrap: {
    alignItems: 'center',
    paddingVertical: spacing.lg
  },
  successIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.semantic.success,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md
  },
  successTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.text.primary,
    marginBottom: spacing.sm
  },
  successDesc: {
    fontSize: 13,
    color: colors.text.secondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: spacing.xl
  },
  closeBtn: {
    backgroundColor: colors.brand.default,
    borderRadius: radii.md,
    paddingHorizontal: spacing.xxl + 4,
    paddingVertical: spacing.md
  },
  closeBtnText: {
    color: colors.text.inverse,
    fontWeight: '700'
  }
});