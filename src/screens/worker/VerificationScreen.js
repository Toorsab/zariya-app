import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  TextInput, ScrollView, Alert, ActivityIndicator, Dimensions, Image,
  KeyboardAvoidingView, Platform
} from 'react-native';
import { Video, ResizeMode } from 'expo-av';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { logSupabaseError } from '../../utils/errors';

const STEPS = [
  { id: 1, title: 'CNIC Number', icon: '🪪', desc: 'Apna CNIC number confirm karein' },
  { id: 2, title: 'Phone Verify', icon: '📱', desc: 'Phone number confirm karein' },
  { id: 3, title: 'Trade Confirm', icon: '🔧', desc: 'Apna hunar confirm karein' },
  { id: 4, title: 'Selfie Lein', icon: '🤳', desc: 'CNIC ke saath selfie lein' },
  { id: 5, title: 'Submit', icon: '✅', desc: 'Request bhejein' },
];

export default function VerificationScreen({ navigation }) {
  const { profile, fetchProfile } = useAuth();
  const [step, setStep] = useState(1);
  const [cnic, setCnic] = useState('');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [experience, setExperience] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [selfieUri, setSelfieUri] = useState(null);
  const [selfieUrl, setSelfieUrl] = useState(null);
  const [selfieUploading, setSelfieUploading] = useState(false);
  const [cnicFrontUri, setCnicFrontUri] = useState(null);
  const [cnicFrontUrl, setCnicFrontUrl] = useState(null);
  const [cnicFrontUploading, setCnicFrontUploading] = useState(false);
  const [cnicBackUri, setCnicBackUri] = useState(null);
  const [cnicBackUrl, setCnicBackUrl] = useState(null);
  const [cnicBackUploading, setCnicBackUploading] = useState(false);

  // Step 1 "Aage" is only enabled once CNIC number is fully entered
  // (15 chars with dashes) AND both CNIC photos have finished uploading.
  const canProceedStep1 = cnic.length >= 15 && !!cnicFrontUrl && !!cnicBackUrl;

  const formatCnic = (text) => {
    const nums = text.replace(/\D/g, '').slice(0, 13);
    if (nums.length <= 5) return nums;
    if (nums.length <= 12) return nums.slice(0,5) + '-' + nums.slice(5);
    return nums.slice(0,5) + '-' + nums.slice(5,12) + '-' + nums.slice(12);
  };

  // side is 'front' or 'back'. Lets the worker pick camera or gallery,
  // then uploads immediately to verification-docs/{profile.id}/cnic_{side}.jpg
  const pickCnicPhoto = (side) => {
    Alert.alert(
      side === 'front' ? 'CNIC Front' : 'CNIC Back',
      'Photo kaise lein?',
      [
        { text: '📷 Camera', onPress: () => captureCnicPhoto(side, 'camera') },
        { text: '🖼️ Gallery', onPress: () => captureCnicPhoto(side, 'gallery') },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  const captureCnicPhoto = async (side, source) => {
    const setUri = side === 'front' ? setCnicFrontUri : setCnicBackUri;
    const setUrl = side === 'front' ? setCnicFrontUrl : setCnicBackUrl;
    const setUploading = side === 'front' ? setCnicFrontUploading : setCnicBackUploading;

    let result;
    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Camera Permission', 'Photo lene ke liye camera ki ijazat zaroori hai.');
        return;
      }
      result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.7,
      });
    } else {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Gallery Permission', 'Photo chunne ke liye gallery ki ijazat zaroori hai.');
        return;
      }
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.7,
      });
    }
    if (result.canceled || !result.assets?.length) return;

    const uri = result.assets[0].uri;
    setUri(uri);
    setUrl(null);
    setUploading(true);
    try {
      const response = await fetch(uri);
      const blob = await response.blob();
      const path = `${profile.id}/cnic_${side}.jpg`;
      const { error: uploadError } = await supabase.storage
        .from('verification-docs')
        .upload(path, blob, { contentType: 'image/jpeg', upsert: true });
      if (uploadError) throw uploadError;

      // SECURITY FIX: verification-docs bucket is private — CNIC photos are
      // sensitive government ID data. Store only the storage path, NOT a
      // public URL. A signed URL is generated fresh wherever the image needs
      // to be displayed (worker's own screen here, admin panel separately).
      const { data: signedData, error: signError } = await supabase.storage
        .from('verification-docs')
        .createSignedUrl(path, 60 * 60); // 1 hour — enough for this screen session
      if (signError) throw signError;
      setUrl(path); // store the PATH in DB, not a URL — see submitVerification()
      setUri(signedData?.signedUrl || uri); // use signed URL for immediate preview
    } catch (e) {
      logSupabaseError({ message: e?.message }, `CNIC ${side} upload karte waqt`);
      Alert.alert('Error', 'Photo upload nahi ho saki, dobara koshish karein.');
      setUri(null);
    } finally {
      setUploading(false);
    }
  };

  const takeSelfie = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Camera Permission', 'Selfie lene ke liye camera ki ijazat zaroori hai.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (result.canceled || !result.assets?.length) return;

    const uri = result.assets[0].uri;
    setSelfieUri(uri);
    setSelfieUrl(null);
    setSelfieUploading(true);
    try {
      const response = await fetch(uri);
      const blob = await response.blob();
      const path = `${profile.id}/selfie.jpg`;
      const { error: uploadError } = await supabase.storage
        .from('verification-docs')
        .upload(path, blob, { contentType: 'image/jpeg', upsert: true });
      if (uploadError) throw uploadError;

      // SECURITY FIX: same as CNIC photos — store path only, signed URL for preview
      const { data: signedData, error: signError } = await supabase.storage
        .from('verification-docs')
        .createSignedUrl(path, 60 * 60);
      if (signError) throw signError;
      setSelfieUrl(path); // store PATH in DB
      setSelfieUri(signedData?.signedUrl || uri); // signed URL for immediate preview
    } catch (e) {
      logSupabaseError({ message: e?.message }, 'Selfie upload karte waqt');
      Alert.alert('Error', 'Selfie upload nahi ho saki, dobara koshish karein.');
      setSelfieUri(null);
    } finally {
      setSelfieUploading(false);
    }
  };

  const retakeSelfie = () => {
    setSelfieUri(null);
    setSelfieUrl(null);
  };

  const submitVerification = async () => {
    setLoading(true);
    try {
      const { error } = await supabase.from('profiles').update({
        cnic: cnic,
        cnic_front_url: cnicFrontUrl,
        cnic_back_url: cnicBackUrl,
        verification_status: 'pending',
        experience: experience,
        selfie_url: selfieUrl,
      }).eq('id', profile.id);
      if (error) throw error; // BUG FIX: this update's error was previously ignored, causing a false "submitted" success
      await fetchProfile(profile.id);
      setSubmitted(true);
    } catch (e) {
      logSupabaseError({ message: e?.message }, 'Verification submit karte waqt');
      Alert.alert('Error', e.message || 'Verification submit nahi ho saki, dobara koshish karein.');
    } finally {
      setLoading(false);
    }
  };

  if (submitted || profile?.verification_status === 'pending') {
    return (
      <View style={styles.container}>
        <View style={styles.resultCard}>
          <Text style={styles.resultEmoji}>⏳</Text>
          <Text style={styles.resultTitle}>Request Bhej Di Gayi!</Text>
          <Text style={styles.resultDesc}>
            Aapki verification request admin ke paas gayi hai.{'\n'}
            24-48 ghante mein review hogi.{'\n\n'}
            Verify hone ke baad aap bookings accept kar paenge.
          </Text>
          <View style={styles.statusCard}>
            <Text style={styles.statusLabel}>Status</Text>
            <View style={styles.pendingBadge}>
              <Text style={styles.pendingText}>⏳ Review Mein Hai</Text>
            </View>
          </View>
          <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
            <Text style={styles.backBtnText}>← Profile Par Jao</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  if (profile?.is_verified) {
    return (
      <View style={styles.container}>
        <View style={styles.resultCard}>
          <Text style={styles.resultEmoji}>✅</Text>
          <Text style={styles.resultTitle}>Aap Verified Hain!</Text>
          <Text style={styles.resultDesc}>Aapka account verify ho chuka hai. Ab aap kaam accept kar sakte hain.</Text>
          <TouchableOpacity style={[styles.backBtn, { backgroundColor: '#22C55E' }]} onPress={() => navigation.goBack()}>
            <Text style={[styles.backBtnText, { color: '#fff' }]}>← Wapas Jaen</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 40 }}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backLink}>← Wapas</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Verification</Text>
        <Text style={styles.headerSub}>Step {step} of {STEPS.length}</Text>
      </View>

      {/* Progress */}
      <View style={styles.progressRow}>
        {STEPS.map((s, i) => (
          <View key={s.id} style={styles.progressItem}>
            <View style={[styles.progressCircle, step >= s.id && styles.progressCircleActive]}>
              <Text style={[styles.progressNum, step >= s.id && styles.progressNumActive]}>
                {step > s.id ? '✓' : s.id}
              </Text>
            </View>
            {i < STEPS.length - 1 && (
              <View style={[styles.progressLine, step > s.id && styles.progressLineActive]} />
            )}
          </View>
        ))}
      </View>

      <View style={styles.body}>
        {/* STEP 1 - CNIC */}
        {step === 1 && (
          <View>
            <Text style={styles.stepIcon}>🪪</Text>
            <Text style={styles.stepTitle}>CNIC Number</Text>
            <Text style={styles.stepDesc}>Apna valid CNIC number daalen</Text>
            <TextInput
              style={styles.input}
              placeholder="XXXXX-XXXXXXX-X"
              value={cnic}
              onChangeText={t => setCnic(formatCnic(t))}
              keyboardType="numeric"
              maxLength={15}
              placeholderTextColor="#A09DB0"
              autoFocus
            />

            {/* CNIC Front / Back photo uploads */}
            <Text style={styles.cnicPhotoLabel}>CNIC ki Photos Lagayen</Text>
            <View style={styles.cnicPhotoRow}>
              <View style={styles.cnicPhotoCol}>
                <TouchableOpacity
                  style={styles.cnicPhotoBtn}
                  onPress={() => pickCnicPhoto('front')}
                  disabled={cnicFrontUploading}>
                  {cnicFrontUploading ? (
                    <ActivityIndicator color="#F5A623" size="small" />
                  ) : cnicFrontUri ? (
                    <Image source={{ uri: cnicFrontUri }} style={styles.cnicThumb} />
                  ) : (
                    <>
                      <Text style={styles.cnicPhotoIcon}>📷</Text>
                      <Text style={styles.cnicPhotoBtnText}>CNIC Front</Text>
                    </>
                  )}
                </TouchableOpacity>
                {cnicFrontUrl && <Text style={styles.cnicPhotoDone}>✓ Upload ho gaya</Text>}
              </View>

              <View style={styles.cnicPhotoCol}>
                <TouchableOpacity
                  style={styles.cnicPhotoBtn}
                  onPress={() => pickCnicPhoto('back')}
                  disabled={cnicBackUploading}>
                  {cnicBackUploading ? (
                    <ActivityIndicator color="#F5A623" size="small" />
                  ) : cnicBackUri ? (
                    <Image source={{ uri: cnicBackUri }} style={styles.cnicThumb} />
                  ) : (
                    <>
                      <Text style={styles.cnicPhotoIcon}>📷</Text>
                      <Text style={styles.cnicPhotoBtnText}>CNIC Back</Text>
                    </>
                  )}
                </TouchableOpacity>
                {cnicBackUrl && <Text style={styles.cnicPhotoDone}>✓ Upload ho gaya</Text>}
              </View>
            </View>

            <View style={styles.infoBox}>
              <Text style={styles.infoText}>ℹ️ CNIC sirf verification ke liye use hoga — customers ko nahi dikhega</Text>
            </View>

            {/* Tutorial Video */}
            <Text style={styles.videoLabel}>📹 Verification Process Dekhein</Text>
            <View style={styles.videoWrap}>
              <Video
                source={require('../../../assets/verification-tutorial.mp4')}
                style={styles.video}
                useNativeControls
                resizeMode={ResizeMode.CONTAIN}
                isLooping={false}
              />
            </View>
            <Text style={styles.videoCaption}>Yeh video dekhein taake verification process samajh aaye</Text>

            <TouchableOpacity
              style={[styles.nextBtn, !canProceedStep1 && styles.btnDisabled]}
              onPress={() => canProceedStep1 && setStep(2)}
              disabled={!canProceedStep1}>
              <Text style={styles.nextBtnText}>Aage Barhen →</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* STEP 2 - Phone */}
        {step === 2 && (
          <View>
            <Text style={styles.stepIcon}>📱</Text>
            <Text style={styles.stepTitle}>Phone Number</Text>
            <Text style={styles.stepDesc}>Confirm karein ke phone number sahi hai</Text>
            <TextInput
              style={styles.input}
              placeholder="03XX-XXXXXXX"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              placeholderTextColor="#A09DB0"
            />
            <TouchableOpacity
              style={[styles.nextBtn, phone.length < 10 && styles.btnDisabled]}
              onPress={() => phone.length >= 10 && setStep(3)}
              disabled={phone.length < 10}>
              <Text style={styles.nextBtnText}>Aage Barhen →</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* STEP 3 - Experience */}
        {step === 3 && (
          <View>
            <Text style={styles.stepIcon}>🔧</Text>
            <Text style={styles.stepTitle}>Tajruba Batain</Text>
            <Text style={styles.stepDesc}>Kitne saal se yeh kaam kar rahe hain?</Text>
            <View style={styles.expGrid}>
              {['1 saal se kam', '1-3 saal', '3-5 saal', '5-10 saal', '10+ saal'].map(e => (
                <TouchableOpacity
                  key={e}
                  style={[styles.expCard, experience === e && styles.expCardActive]}
                  onPress={() => setExperience(e)}>
                  <Text style={[styles.expText, experience === e && styles.expTextActive]}>{e}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity
              style={[styles.nextBtn, !experience && styles.btnDisabled]}
              onPress={() => experience && setStep(4)}
              disabled={!experience}>
              <Text style={styles.nextBtnText}>Aage Barhen →</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* STEP 4 - Selfie with CNIC */}
        {step === 4 && (
          <View>
            <Text style={styles.stepIcon}>🤳</Text>
            <Text style={styles.stepTitle}>Selfie Lein</Text>
            <Text style={styles.stepDesc}>
              CNIC haath mein pakad ke apni selfie lein — yeh anti-fraud ke liye zaroori hai
            </Text>

            {selfieUri ? (
              <View>
                <Image source={{ uri: selfieUri }} style={styles.selfiePreview} />
                {selfieUploading && (
                  <View style={styles.selfieUploadingRow}>
                    <ActivityIndicator color="#F5A623" size="small" />
                    <Text style={styles.selfieUploadingText}>Upload ho raha hai...</Text>
                  </View>
                )}
                <TouchableOpacity style={styles.retakeBtn} onPress={retakeSelfie} disabled={selfieUploading}>
                  <Text style={styles.retakeBtnText}>🔄 Dobara Lein</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity style={styles.selfiePlaceholder} onPress={takeSelfie}>
                <Text style={styles.selfiePlaceholderIcon}>📷</Text>
                <Text style={styles.selfiePlaceholderText}>Selfie Lein</Text>
              </TouchableOpacity>
            )}

            <View style={styles.infoBox}>
              <Text style={styles.infoText}>ℹ️ Yeh selfie sirf verification ke liye use hogi — customers ko nahi dikhegi</Text>
            </View>

            <TouchableOpacity
              style={[styles.nextBtn, (!selfieUrl || selfieUploading) && styles.btnDisabled]}
              onPress={() => selfieUrl && !selfieUploading && setStep(5)}
              disabled={!selfieUrl || selfieUploading}>
              <Text style={styles.nextBtnText}>Aage Barhen →</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* STEP 5 - Confirm */}
        {step === 5 && (
          <View>
            <Text style={styles.stepIcon}>✅</Text>
            <Text style={styles.stepTitle}>Confirm Karein</Text>
            <Text style={styles.stepDesc}>Sab details check karein aur submit karein</Text>
            <View style={styles.confirmCard}>
              <View style={styles.confirmRow}>
                <Text style={styles.confirmLabel}>🪪 CNIC</Text>
                <Text style={styles.confirmValue}>{cnic}</Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.confirmRow}>
                <Text style={styles.confirmLabel}>📱 Phone</Text>
                <Text style={styles.confirmValue}>{phone}</Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.confirmRow}>
                <Text style={styles.confirmLabel}>🔧 Trade</Text>
                <Text style={styles.confirmValue}>{profile?.service_type?.replace('_', ' ')}</Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.confirmRow}>
                <Text style={styles.confirmLabel}>📅 Tajruba</Text>
                <Text style={styles.confirmValue}>{experience}</Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.confirmRow}>
                <Text style={styles.confirmLabel}>🤳 Selfie</Text>
                <Text style={styles.confirmValue}>{selfieUrl ? '✓ Liya Gaya' : '—'}</Text>
              </View>
            </View>
            <View style={styles.infoBox}>
              <Text style={styles.infoText}>📋 Admin 24-48 ghante mein review karega. Tab tak aap app use kar sakte hain lekin bookings accept nahi hogi.</Text>
            </View>
            <TouchableOpacity style={styles.submitBtn} onPress={submitVerification} disabled={loading}>
              {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitBtnText}>✅ Verification Submit Karein</Text>}
            </TouchableOpacity>
          </View>
        )}
      </View>
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F6F2' },
  header: { backgroundColor: '#1C1C2E', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingTop: 55, paddingBottom: 16 },
  backLink: { color: '#F5A623', fontSize: 14, fontWeight: '600' },
  headerTitle: { color: '#fff', fontSize: 17, fontWeight: '800' },
  headerSub: { color: 'rgba(255,255,255,0.4)', fontSize: 12 },
  progressRow: { flexDirection: 'row', alignItems: 'center', padding: 20, backgroundColor: '#1C1C2E', borderBottomLeftRadius: 20, borderBottomRightRadius: 20, marginBottom: 8 },
  progressItem: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  progressCircle: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#2A2A3E', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#3A3A4E' },
  progressCircleActive: { backgroundColor: '#F5A623', borderColor: '#F5A623' },
  progressNum: { fontSize: 12, fontWeight: '800', color: '#555' },
  progressNumActive: { color: '#000' },
  progressLine: { flex: 1, height: 2, backgroundColor: '#2A2A3E', marginHorizontal: 4 },
  progressLineActive: { backgroundColor: '#F5A623' },
  body: { padding: 20 },
  stepIcon: { fontSize: 48, marginBottom: 12 },
  stepTitle: { fontSize: 24, fontWeight: '800', color: '#1C1C2E', marginBottom: 6 },
  stepDesc: { fontSize: 14, color: '#6B6980', marginBottom: 20 },
  input: { backgroundColor: '#fff', borderRadius: 14, padding: 16, fontSize: 16, color: '#1C1C2E', borderWidth: 1, borderColor: '#EEECEA', marginBottom: 14, letterSpacing: 1 },
  cnicPhotoLabel: { fontSize: 13, fontWeight: '700', color: '#1C1C2E', marginBottom: 10 },
  cnicPhotoRow: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  cnicPhotoCol: { flex: 1, alignItems: 'center' },
  cnicPhotoBtn: {
    width: '100%', height: 90, borderRadius: 14, backgroundColor: '#fff',
    borderWidth: 2, borderColor: '#EEECEA', borderStyle: 'dashed',
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  },
  cnicPhotoIcon: { fontSize: 24, marginBottom: 4 },
  cnicPhotoBtnText: { fontSize: 12, fontWeight: '700', color: '#6B6980' },
  cnicThumb: { width: 80, height: 80, borderRadius: 10 },
  cnicPhotoDone: { fontSize: 11, color: '#22C55E', fontWeight: '700', marginTop: 6 },
  infoBox: { backgroundColor: '#EFF6FF', borderRadius: 12, padding: 12, marginBottom: 16, borderWidth: 1, borderColor: '#BFDBFE' },
  infoText: { fontSize: 12, color: '#3B82F6', lineHeight: 18 },
  videoLabel: { fontSize: 13, fontWeight: '700', color: '#1C1C2E', marginBottom: 10 },
  videoWrap: { borderRadius: 14, overflow: 'hidden', backgroundColor: '#000', marginBottom: 8 },
  video: { width: '100%', height: 200 },
  videoCaption: { fontSize: 11, color: '#A09DB0', marginBottom: 20, textAlign: 'center' },
  selfiePlaceholder: {
    backgroundColor: '#fff', borderRadius: 16, borderWidth: 2, borderColor: '#EEECEA',
    borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center',
    paddingVertical: 50, marginBottom: 16,
  },
  selfiePlaceholderIcon: { fontSize: 40, marginBottom: 10 },
  selfiePlaceholderText: { fontSize: 15, fontWeight: '700', color: '#6B6980' },
  selfiePreview: { width: '100%', aspectRatio: 1, borderRadius: 16, marginBottom: 12, backgroundColor: '#000' },
  selfieUploadingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 12 },
  selfieUploadingText: { fontSize: 12, color: '#6B6980' },
  retakeBtn: {
    backgroundColor: '#F7F6F2', borderRadius: 12, padding: 13, alignItems: 'center',
    borderWidth: 1, borderColor: '#EEECEA', marginBottom: 16,
  },
  retakeBtnText: { color: '#6B6980', fontWeight: '700', fontSize: 14 },
  expGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 20 },
  expCard: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: 12, borderWidth: 2, borderColor: '#EEECEA', backgroundColor: '#fff' },
  expCardActive: { borderColor: '#F5A623', backgroundColor: '#FEF3DC' },
  expText: { fontSize: 13, fontWeight: '600', color: '#6B6980' },
  expTextActive: { color: '#D4851A', fontWeight: '700' },
  confirmCard: { backgroundColor: '#fff', borderRadius: 16, overflow: 'hidden', marginBottom: 14, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 2 },
  confirmRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14 },
  confirmLabel: { fontSize: 13, color: '#6B6980' },
  confirmValue: { fontSize: 13, fontWeight: '700', color: '#1C1C2E' },
  divider: { height: 1, backgroundColor: '#F0EEE8', marginHorizontal: 14 },
  nextBtn: { backgroundColor: '#F5A623', borderRadius: 14, padding: 16, alignItems: 'center' },
  btnDisabled: { opacity: 0.4 },
  nextBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  submitBtn: { backgroundColor: '#22C55E', borderRadius: 14, padding: 16, alignItems: 'center' },
  submitBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  resultCard: { margin: 24, marginTop: 80, backgroundColor: '#fff', borderRadius: 24, padding: 28, alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 16, elevation: 6 },
  resultEmoji: { fontSize: 56, marginBottom: 16 },
  resultTitle: { fontSize: 24, fontWeight: '800', color: '#1C1C2E', marginBottom: 10 },
  resultDesc: { fontSize: 14, color: '#6B6980', textAlign: 'center', lineHeight: 22, marginBottom: 20 },
  statusCard: { backgroundColor: '#F7F6F2', borderRadius: 14, padding: 14, width: '100%', marginBottom: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  statusLabel: { fontSize: 13, color: '#6B6980', fontWeight: '600' },
  pendingBadge: { backgroundColor: '#FEF3DC', borderRadius: 20, paddingHorizontal: 12, paddingVertical: 5 },
  pendingText: { color: '#D4851A', fontSize: 12, fontWeight: '700' },
  backBtn: { backgroundColor: '#F7F6F2', borderRadius: 14, padding: 14, alignItems: 'center', width: '100%', borderWidth: 1, borderColor: '#EEECEA' },
  backBtnText: { color: '#6B6980', fontWeight: '700', fontSize: 14 },
});
