import React, { useState, useRef, useEffect } from 'react';
import { View, ScrollView, Alert, Platform, KeyboardAvoidingView, StyleSheet } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context';
import { logSupabaseError } from '../../utils/errors';
import { useTheme } from "../../theme/ThemeContext";
import OfflineBanner from '../../components/OfflineBanner';
import { useScreenTracking } from '../../hooks/useScreenTracking';
import { compressWithPreset, MAX_UPLOAD_BYTES } from '../../utils/imageCompression';
import { retryAsync } from '../../utils/retry';
import VerificationHeader from '../../components/worker/VerificationHeader';
import VerificationResultCard from '../../components/worker/VerificationResultCard';
import CnicStep from '../../components/worker/verificationSteps/CnicStep';
import { ExperienceStep } from '../../components/worker/verificationSteps/PhoneAndExperienceSteps';
import PhoneVerifyStep from '../../components/worker/verificationSteps/PhoneVerifyStep';
import SelfieStep from '../../components/worker/verificationSteps/SelfieStep';
import ConfirmStep from '../../components/worker/verificationSteps/ConfirmStep';
import { isValidLocalPhone, toE164 } from '../../utils/phone';
export default function VerificationScreen({
  navigation
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  const {
    profile,
    fetchProfile
  } = useAuth();
  const {
    reportLoaded
  } = useScreenTracking('Verification');

  // Phone signups already prove ownership of their number via OTP at
  // signup (see PhoneOtpScreen) — re-collecting and re-verifying it here
  // is redundant. Only Google-OAuth workers (no phone on the account yet)
  // go through the phone step, and when they do it's a real OTP check,
  // not just a free-text "confirm your number" field.
  const phoneAlreadyVerified = profile?.auth_provider === 'phone' && !!profile?.phone;
  const [step, setStep] = useState(1);
  const [cnic, setCnic] = useState('');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [phoneOtpSent, setPhoneOtpSent] = useState(false);
  const [phoneOtpCode, setPhoneOtpCode] = useState('');
  const [phoneOtpLoading, setPhoneOtpLoading] = useState(false);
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
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Step 1 "Aage" is only enabled once CNIC number is fully entered
  // (15 chars with dashes) AND both CNIC photos have finished uploading.
  const canProceedStep1 = cnic.length >= 15 && !!cnicFrontUrl && !!cnicBackUrl;
  const formatCnic = text => {
    const nums = text.replace(/\D/g, '').slice(0, 13);
    if (nums.length <= 5) return nums;
    if (nums.length <= 12) return nums.slice(0, 5) + '-' + nums.slice(5);
    return nums.slice(0, 5) + '-' + nums.slice(5, 12) + '-' + nums.slice(12);
  };

  // side is 'front' or 'back'. Lets the worker pick camera or gallery,
  // then uploads immediately to verification-docs/{profile.id}/cnic_{side}.jpg
  const pickCnicPhoto = side => {
    Alert.alert(side === 'front' ? 'CNIC Front' : 'CNIC Back', 'How would you like to take the photo?', [{
      text: '📷 Camera',
      onPress: () => captureCnicPhoto(side, 'camera')
    }, {
      text: '🖼️ Gallery',
      onPress: () => captureCnicPhoto(side, 'gallery')
    }, {
      text: 'Cancel',
      style: 'cancel'
    }]);
  };
  const captureCnicPhoto = async (side, source) => {
    const setUri = side === 'front' ? setCnicFrontUri : setCnicBackUri;
    const setUrl = side === 'front' ? setCnicFrontUrl : setCnicBackUrl;
    const setUploading = side === 'front' ? setCnicFrontUploading : setCnicBackUploading;
    let result;
    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Camera Permission', 'Camera access is required to take a photo.');
        return;
      }
      result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 0.7
      });
    } else {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Gallery Permission', 'Gallery access is required to choose a photo.');
        return;
      }
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 0.7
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
        Alert.alert('Image Too Large', 'This image is still too large even after compression. Please try a different image.');
        setUri(null);
        return;
      }
      const path = `${profile.id}/cnic_${side}.webp`;
      const {
        error: uploadError
      } = await retryAsync(async () => {
        // Use ArrayBuffer instead of Blob — more reliable in React Native
        // Blob can cause "Network request failed" on some Android versions
        const response = await fetch(compressed.uri);
        const arrayBuffer = await response.arrayBuffer();
        return supabase.storage.from('verification-docs').upload(path, arrayBuffer, {
          contentType: 'image/webp',
          upsert: true
        });
      }, 3);
      if (uploadError) throw uploadError;

      // SECURITY FIX: verification-docs bucket is private — CNIC photos are
      // sensitive government ID data. Store only the storage path, NOT a
      // public URL. A signed URL is generated fresh wherever the image needs
      // to be displayed (worker's own screen here, admin panel separately).
      const {
        data: signedData,
        error: signError
      } = await supabase.storage.from('verification-docs').createSignedUrl(path, 60 * 60); // 1 hour — enough for this screen session
      if (signError) throw signError;
      if (!isMountedRef.current) return;
      setUrl(path); // store the PATH in DB, not a URL — see submitVerification()
      setUri(signedData?.signedUrl || uri); // use signed URL for immediate preview
    } catch (e) {
      if (!isMountedRef.current) return;
      logSupabaseError({
        message: e?.message
      }, `CNIC ${side} upload karte waqt`);
      Alert.alert('Error', 'Photo could not be uploaded. Please try again.');
      setUri(null);
    } finally {
      if (isMountedRef.current) setUploading(false);
    }
  };
  const takeSelfie = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Camera Permission', 'Camera access is required to take a selfie.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: false,
      quality: 0.7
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
        Alert.alert('Image Too Large', 'This image is still too large even after compression. Please try a different image.');
        setSelfieUri(null);
        return;
      }
      const path = `${profile.id}/selfie.webp`;
      const {
        error: uploadError
      } = await retryAsync(async () => {
        const response = await fetch(compressed.uri);
        const arrayBuffer = await response.arrayBuffer();
        return supabase.storage.from('verification-docs').upload(path, arrayBuffer, {
          contentType: 'image/webp',
          upsert: true
        });
      }, 3);
      if (uploadError) throw uploadError;

      // SECURITY FIX: same as CNIC photos — store path only, signed URL for preview
      const {
        data: signedData,
        error: signError
      } = await supabase.storage.from('verification-docs').createSignedUrl(path, 60 * 60);
      if (signError) throw signError;
      if (!isMountedRef.current) return;
      setSelfieUrl(path); // store PATH in DB
      setSelfieUri(signedData?.signedUrl || uri); // signed URL for immediate preview
    } catch (e) {
      if (!isMountedRef.current) return;
      logSupabaseError({
        message: e?.message
      }, 'Selfie upload karte waqt');
      Alert.alert('Error', 'Selfie could not be uploaded. Please try again.');
      setSelfieUri(null);
    } finally {
      if (isMountedRef.current) setSelfieUploading(false);
    }
  };
  const retakeSelfie = () => {
    setSelfieUri(null);
    setSelfieUrl(null);
  };

  // ── Phone OTP (OAuth workers only — see phoneAlreadyVerified above) ────
  // Uses Supabase's phone_change flow (updateUser + verifyOtp type
  // 'phone_change') rather than signInWithOtp: the worker already has an
  // authenticated session from Google sign-in, so this attaches and
  // verifies a phone number onto that existing user rather than starting
  // a separate, competing sign-in.
  const sendPhoneVerifyOtp = async () => {
    if (!isValidLocalPhone(phone)) {
      Alert.alert('Error', 'Sahi phone number darj karein.');
      return;
    }
    setPhoneOtpLoading(true);
    try {
      const {
        error
      } = await supabase.auth.updateUser({
        phone: toE164(phone)
      });
      if (error) throw error;
      setPhoneOtpSent(true);
      setPhoneOtpCode('');
    } catch (e) {
      logSupabaseError({
        message: e?.message
      }, 'Phone verify OTP send karte waqt');
      Alert.alert('Error', e.message || 'Code bhej nahi saka. Dobara koshish karein.');
    } finally {
      setPhoneOtpLoading(false);
    }
  };

  // Auto-fires once 6 digits are entered — no separate "Confirm" tap
  // needed, see PhoneVerifyStep.
  const verifyPhoneOtpCode = async code => {
    setPhoneOtpLoading(true);
    try {
      const {
        error
      } = await supabase.auth.verifyOtp({
        phone: toE164(phone),
        token: code,
        type: 'phone_change'
      });
      if (error) throw error;
      if (!isMountedRef.current) return;
      setStep(3);
    } catch (e) {
      if (!isMountedRef.current) return;
      logSupabaseError({
        message: e?.message
      }, 'Phone OTP verify karte waqt');
      Alert.alert('Galat Code', 'Yeh code sahi nahi hai. Dobara koshish karein.');
      setPhoneOtpCode('');
    } finally {
      if (isMountedRef.current) setPhoneOtpLoading(false);
    }
  };
  const submitVerification = async () => {
    setLoading(true);
    try {
      const {
        error
      } = await supabase.from('profiles').update({
        cnic: cnic,
        cnic_front_url: cnicFrontUrl,
        cnic_back_url: cnicBackUrl,
        verification_status: 'pending',
        experience: experience,
        selfie_url: selfieUrl
      }).eq('id', profile.id);
      if (error) throw error; // BUG FIX: this update's error was previously ignored, causing a false "submitted" success
      await fetchProfile(profile.id);
      if (!isMountedRef.current) return;
      setSubmitted(true);
    } catch (e) {
      if (!isMountedRef.current) return;
      logSupabaseError({
        message: e?.message
      }, 'Verification submit karte waqt');
      // 23505 = unique_violation — this CNIC is already registered against
      // another worker account (idx_profiles_unique_worker_cnic).
      if (e?.code === '23505') {
        Alert.alert('CNIC Already Registered', 'Yeh CNIC number pehle se kisi aur worker account se register hai. Agar yeh aapka hi CNIC hai, support se rabta karein.');
      } else {
        Alert.alert('Error', e.message || 'Verification could not be submitted. Please try again.');
      }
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
  return <KeyboardAvoidingView style={{
    flex: 1
  }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={styles.container} contentContainerStyle={{
      paddingBottom: 40
    }}>
        <OfflineBanner />
        <VerificationHeader step={step} skipPhoneStep={phoneAlreadyVerified} onBack={() => navigation.goBack()} />

        <View style={styles.body}>
          {step === 1 && <CnicStep cnic={cnic} onChangeCnic={t => setCnic(formatCnic(t))} cnicFrontUri={cnicFrontUri} cnicFrontUrl={cnicFrontUrl} cnicFrontUploading={cnicFrontUploading} cnicBackUri={cnicBackUri} cnicBackUrl={cnicBackUrl} cnicBackUploading={cnicBackUploading} onPickCnicPhoto={pickCnicPhoto} canProceed={canProceedStep1} onNext={() => canProceedStep1 && setStep(phoneAlreadyVerified ? 3 : 2)} />}

          {step === 2 && !phoneAlreadyVerified && <PhoneVerifyStep phone={phone} onChangePhone={setPhone} otpSent={phoneOtpSent} otpCode={phoneOtpCode} onChangeOtpCode={code => {
          setPhoneOtpCode(code);
          if (code.length === 6) verifyPhoneOtpCode(code);
        }} otpLoading={phoneOtpLoading} onSendOtp={sendPhoneVerifyOtp} onResendOtp={sendPhoneVerifyOtp} onChangeNumber={() => {
          setPhoneOtpSent(false);
          setPhoneOtpCode('');
        }} />}

          {step === 3 && <ExperienceStep experience={experience} onSelectExperience={setExperience} onNext={() => experience && setStep(4)} />}

          {step === 4 && <SelfieStep selfieUri={selfieUri} selfieUrl={selfieUrl} selfieUploading={selfieUploading} onTakeSelfie={takeSelfie} onRetake={retakeSelfie} onNext={() => selfieUrl && !selfieUploading && setStep(5)} />}

          {step === 5 && <ConfirmStep cnic={cnic} phone={phone} serviceType={profile?.service_type} experience={experience} selfieUrl={selfieUrl} loading={loading} onSubmit={submitVerification} />}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>;
}
const createStyles = colors => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface.background
  },
  body: {
    padding: 20
  }
});