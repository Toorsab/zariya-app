import React, { useState, useRef, useEffect } from 'react';
import { View, ScrollView, Alert, Platform, KeyboardAvoidingView, StyleSheet } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context';
import { logSupabaseError } from '../../utils/errors';
import { colors } from '../../theme/tokens';
import OfflineBanner from '../../components/OfflineBanner';
import { useScreenTracking } from '../../hooks/useScreenTracking';
import { compressWithPreset, MAX_UPLOAD_BYTES } from '../../utils/imageCompression';
import { retryAsync } from '../../utils/retry';

import VerificationHeader from '../../components/worker/VerificationHeader';
import VerificationResultCard from '../../components/worker/VerificationResultCard';
import CnicStep from '../../components/worker/verificationSteps/CnicStep';
import { PhoneStep, ExperienceStep } from '../../components/worker/verificationSteps/PhoneAndExperienceSteps';
import SelfieStep from '../../components/worker/verificationSteps/SelfieStep';
import ConfirmStep from '../../components/worker/verificationSteps/ConfirmStep';

export default function VerificationScreen({ navigation }) {
  const { profile, fetchProfile } = useAuth();
  const { reportLoaded } = useScreenTracking('Verification');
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

  // isMounted guard — camera/gallery pickers and storage uploads here can
  // take a while (user framing a photo, slow connection), and a user can
  // easily back out of this screen mid-upload. Without this, the upload's
  // .then/.finally setState calls fire after unmount. Same pattern as
  // ChatScreen.js/WorkerHomeScreen.js.
  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);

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
        allowsEditing: false,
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
        allowsEditing: false,
        quality: 0.7,
      });
    }
    if (result.canceled || !result.assets?.length) return;
    if (!isMountedRef.current) return;

    const uri = result.assets[0].uri;
    setUri(uri);
    setUrl(null);
    setUploading(true);
    try {
      const compressed = await compressWithPreset(uri, 'cnic');
      if (compressed.size > 0 && compressed.size > MAX_UPLOAD_BYTES) {
        if (!isMountedRef.current) return;
        Alert.alert('Tasveer bohat bari hai', 'Yeh tasveer compress karne ke baad bhi bohat bari hai. Kripya doosri tasveer try karein.');
        setUri(null);
        return;
      }
      const path = `${profile.id}/cnic_${side}.jpg`;
      const { error: uploadError } = await retryAsync(async () => {
        // Use ArrayBuffer instead of Blob — more reliable in React Native
        // Blob can cause "Network request failed" on some Android versions
        const response = await fetch(compressed.uri);
        const arrayBuffer = await response.arrayBuffer();
        return supabase.storage
          .from('verification-docs')
          .upload(path, arrayBuffer, { contentType: 'image/jpeg', upsert: true });
      }, 3);
      if (uploadError) throw uploadError;

      // SECURITY FIX: verification-docs bucket is private — CNIC photos are
      // sensitive government ID data. Store only the storage path, NOT a
      // public URL. A signed URL is generated fresh wherever the image needs
      // to be displayed (worker's own screen here, admin panel separately).
      const { data: signedData, error: signError } = await supabase.storage
        .from('verification-docs')
        .createSignedUrl(path, 60 * 60); // 1 hour — enough for this screen session
      if (signError) throw signError;
      if (!isMountedRef.current) return;
      setUrl(path); // store the PATH in DB, not a URL — see submitVerification()
      setUri(signedData?.signedUrl || uri); // use signed URL for immediate preview
    } catch (e) {
      if (!isMountedRef.current) return;
      logSupabaseError({ message: e?.message }, `CNIC ${side} upload karte waqt`);
      Alert.alert('Error', 'Photo upload nahi ho saki, dobara koshish karein.');
      setUri(null);
    } finally {
      if (isMountedRef.current) setUploading(false);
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
      allowsEditing: false,
      quality: 0.7,
    });
    if (result.canceled || !result.assets?.length) return;
    if (!isMountedRef.current) return;

    const uri = result.assets[0].uri;
    setSelfieUri(uri);
    setSelfieUrl(null);
    setSelfieUploading(true);
    try {
      const compressed = await compressWithPreset(uri, 'selfie');
      if (compressed.size > 0 && compressed.size > MAX_UPLOAD_BYTES) {
        if (!isMountedRef.current) return;
        Alert.alert('Tasveer bohat bari hai', 'Yeh tasveer compress karne ke baad bhi bohat bari hai. Kripya doosri tasveer try karein.');
        setSelfieUri(null);
        return;
      }
      const path = `${profile.id}/selfie.jpg`;
      const { error: uploadError } = await retryAsync(async () => {
        const response = await fetch(compressed.uri);
        const arrayBuffer = await response.arrayBuffer();
        return supabase.storage
          .from('verification-docs')
          .upload(path, arrayBuffer, { contentType: 'image/jpeg', upsert: true });
      }, 3);
      if (uploadError) throw uploadError;

      // SECURITY FIX: same as CNIC photos — store path only, signed URL for preview
      const { data: signedData, error: signError } = await supabase.storage
        .from('verification-docs')
        .createSignedUrl(path, 60 * 60);
      if (signError) throw signError;
      if (!isMountedRef.current) return;
      setSelfieUrl(path); // store PATH in DB
      setSelfieUri(signedData?.signedUrl || uri); // signed URL for immediate preview
    } catch (e) {
      if (!isMountedRef.current) return;
      logSupabaseError({ message: e?.message }, 'Selfie upload karte waqt');
      Alert.alert('Error', 'Selfie upload nahi ho saki, dobara koshish karein.');
      setSelfieUri(null);
    } finally {
      if (isMountedRef.current) setSelfieUploading(false);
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
      if (!isMountedRef.current) return;
      setSubmitted(true);
    } catch (e) {
      if (!isMountedRef.current) return;
      logSupabaseError({ message: e?.message }, 'Verification submit karte waqt');
      Alert.alert('Error', e.message || 'Verification submit nahi ho saki, dobara koshish karein.');
    } finally {
      if (isMountedRef.current) setLoading(false);
    }
  };

  if (submitted || profile?.verification_status === 'pending') {
    return <VerificationResultCard variant="pending" onBack={() => navigation.goBack()} />;
  }

  if (profile?.is_verified) {
    return <VerificationResultCard variant="verified" onBack={() => navigation.goBack()} />;
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 40 }}>
        <OfflineBanner />
        <VerificationHeader step={step} onBack={() => navigation.goBack()} />

        <View style={styles.body}>
          {step === 1 && (
            <CnicStep
              cnic={cnic}
              onChangeCnic={t => setCnic(formatCnic(t))}
              cnicFrontUri={cnicFrontUri}
              cnicFrontUrl={cnicFrontUrl}
              cnicFrontUploading={cnicFrontUploading}
              cnicBackUri={cnicBackUri}
              cnicBackUrl={cnicBackUrl}
              cnicBackUploading={cnicBackUploading}
              onPickCnicPhoto={pickCnicPhoto}
              canProceed={canProceedStep1}
              onNext={() => canProceedStep1 && setStep(2)}
            />
          )}

          {step === 2 && (
            <PhoneStep phone={phone} onChangePhone={setPhone} onNext={() => phone.length >= 10 && setStep(3)} />
          )}

          {step === 3 && (
            <ExperienceStep experience={experience} onSelectExperience={setExperience} onNext={() => experience && setStep(4)} />
          )}

          {step === 4 && (
            <SelfieStep
              selfieUri={selfieUri}
              selfieUrl={selfieUrl}
              selfieUploading={selfieUploading}
              onTakeSelfie={takeSelfie}
              onRetake={retakeSelfie}
              onNext={() => selfieUrl && !selfieUploading && setStep(5)}
            />
          )}

          {step === 5 && (
            <ConfirmStep
              cnic={cnic}
              phone={phone}
              serviceType={profile?.service_type}
              experience={experience}
              selfieUrl={selfieUrl}
              loading={loading}
              onSubmit={submitVerification}
            />
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface.background },
  body: { padding: 20 },
});
