import React, { useState, useCallback, useRef, useEffect } from 'react';
import { View, Alert, Platform, KeyboardAvoidingView, StyleSheet, ScrollView } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from '../../lib/supabase';
import { useCoreAuth, useProfile } from '../../context';
import { logSupabaseError } from '../../utils/errors';
import { spacing, radii } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
import { Text, Card, Button, LoadingState, Icon } from '../../components/ui';
import OfflineBanner from '../../components/OfflineBanner';
import { compressWithPreset } from '../../utils/imageCompression';
import CnicStep from '../../components/worker/verificationSteps/CnicStep';
import { PhoneStep, ExperienceStep } from '../../components/worker/verificationSteps/PhoneAndExperienceSteps';
import SelfieStep from '../../components/worker/verificationSteps/SelfieStep';
import ConfirmStep from '../../components/worker/verificationSteps/ConfirmStep';
const CNIC_REGEX = /^\d{5}-\d{7}-\d$/;
type FlowMode = 'onboarding' | 'reverify';
interface VerificationFlowProps {
  mode: FlowMode;
  // Onboarding mode params (from navigation)
  userId?: string;
  phone?: string;
  email?: string;
  serviceType?: string;
  name?: string;
  age?: number;
  city?: string;
  isNewUser?: boolean;
  onComplete?: () => void; // Called when onboarding completes
  // Re-verify mode params
  profile?: any; // Existing profile from context
  onBack?: () => void;
}
export default function VerificationFlow({
  mode,
  userId,
  phone,
  email,
  serviceType,
  name,
  age,
  city,
  isNewUser,
  onComplete,
  profile,
  onBack
}: VerificationFlowProps) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  const {
    createProfileStep,
    updateProfileStep
  } = useProfile();
  const {
    fetchProfile
  } = useCoreAuth();

  // Step state
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  // Form state
  const [cnic, setCnic] = useState('');
  const [cnicFrontUri, setCnicFrontUri] = useState<string | null>(null);
  const [cnicFrontUrl, setCnicFrontUrl] = useState<string | null>(null);
  const [cnicFrontUploading, setCnicFrontUploading] = useState(false);
  const [cnicBackUri, setCnicBackUri] = useState<string | null>(null);
  const [cnicBackUrl, setCnicBackUrl] = useState<string | null>(null);
  const [cnicBackUploading, setCnicBackUploading] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState(profile?.phone || '');
  const [experience, setExperience] = useState('');
  const [selfieUri, setSelfieUri] = useState<string | null>(null);
  const [selfieUrl, setSelfieUrl] = useState<string | null>(null);
  const [selfieUploading, setSelfieUploading] = useState(false);

  // Mount guard
  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Format CNIC: 12345-1234567-1
  const formatCnic = useCallback((text: string) => {
    const nums = text.replace(/\D/g, '').slice(0, 13);
    if (nums.length <= 5) return nums;
    if (nums.length <= 12) return nums.slice(0, 5) + '-' + nums.slice(5);
    return nums.slice(0, 5) + '-' + nums.slice(5, 12) + '-' + nums.slice(12);
  }, []);

  // Upload helper with compression
  const uploadImage = useCallback(async (localUri: string, folder: string, fileName: string, preset: 'cnic' | 'selfie'): Promise<string> => {
    // Compress image before upload
    const {
      uri: compressedUri
    } = await compressWithPreset(localUri, preset);
    const response = await fetch(compressedUri);
    const arrayBuffer = await response.arrayBuffer();
    const path = `${userId || profile?.id}/${fileName}.jpg`;
    const {
      error
    } = await supabase.storage.from('verification-docs').upload(path, arrayBuffer, {
      contentType: 'image/jpeg',
      upsert: true
    });
    if (error) throw error;
    return path;
  }, [userId, profile?.id]);

  // CNIC photo picker
  const pickCnicPhoto = useCallback(async (side: 'front' | 'back') => {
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
  }, []);
  const captureCnicPhoto = useCallback(async (side: 'front' | 'back', source: 'camera' | 'gallery') => {
    const setUri = side === 'front' ? setCnicFrontUri : setCnicBackUri;
    const setUrl = side === 'front' ? setCnicFrontUrl : setCnicBackUrl;
    const setUploading = side === 'front' ? setCnicFrontUploading : setCnicBackUploading;
    let result;
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Camera Permission', 'Camera access is required to take a photo.');
        return;
      }
      result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.7
      });
    } else {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Gallery Permission', 'Gallery access is required to choose a photo.');
        return;
      }
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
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
      const path = await uploadImage(uri, 'cnic', side, 'cnic');
      const {
        data: signedData,
        error: signError
      } = await supabase.storage.from('verification-docs').createSignedUrl(path, 60 * 60);
      if (signError) throw signError;
      if (!isMountedRef.current) return;
      setUrl(path);
      setUri(signedData?.signedUrl || uri);
    } catch (e: unknown) {
      if (!isMountedRef.current) return;
      logSupabaseError({
        message: (e as Error)?.message
      }, `CNIC ${side} upload`);
      Alert.alert('Error', 'Photo could not be uploaded. Please try again.');
      setUri(null);
    } finally {
      if (isMountedRef.current) setUploading(false);
    }
  }, [uploadImage]);

  // Selfie capture
  const takeSelfie = useCallback(async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Camera Permission', 'Camera access is required to take a selfie.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7
    });
    if (result.canceled || !result.assets?.length) return;
    if (!isMountedRef.current) return;
    const uri = result.assets[0].uri;
    setSelfieUri(uri);
    setSelfieUrl(null);
    setSelfieUploading(true);
    try {
      const path = await uploadImage(uri, 'selfie', 'selfie', 'selfie');
      const {
        data: signedData,
        error: signError
      } = await supabase.storage.from('verification-docs').createSignedUrl(path, 60 * 60);
      if (signError) throw signError;
      if (!isMountedRef.current) return;
      setSelfieUrl(path);
      setSelfieUri(signedData?.signedUrl || uri);
    } catch (e: unknown) {
      if (!isMountedRef.current) return;
      logSupabaseError({
        message: (e as Error)?.message
      }, 'Selfie upload');
      Alert.alert('Error', 'Selfie could not be uploaded. Please try again.');
      setSelfieUri(null);
    } finally {
      if (isMountedRef.current) setSelfieUploading(false);
    }
  }, [uploadImage]);
  const retakeSelfie = useCallback(() => {
    setSelfieUri(null);
    setSelfieUrl(null);
  }, []);

  // Step validation
  const canProceedStep1 = CNIC_REGEX.test(cnic) && !!cnicFrontUrl && !!cnicBackUrl;
  const canProceedStep2 = phoneNumber.length >= 10;
  const canProceedStep3 = !!experience;
  const canProceedStep4 = !!selfieUrl && !selfieUploading;

  // Submit / Complete
  const handleSubmit = useCallback(async () => {
    setLoading(true);
    try {
      const profileId = userId || profile?.id;
      if (!profileId) throw new Error('User ID missing');
      if (mode === 'onboarding') {
        // Create full profile with verification data
        await createProfileStep(profileId, {
          phone: phone ?? undefined,
          email: email ?? undefined,
          name: name ?? undefined,
          serviceType: serviceType ?? undefined,
          age: age ?? undefined,
          city: city ?? undefined,
          cnic: cnic.trim() || undefined,
          cnicFrontUrl: cnicFrontUrl ?? undefined,
          cnicBackUrl: cnicBackUrl ?? undefined,
          selfieUrl: selfieUrl ?? undefined
        });
      } else {
        // Re-verification: update existing profile
        await updateProfileStep(profileId, {
          cnic: cnic.trim() || null,
          cnic_front_url: cnicFrontUrl,
          cnic_back_url: cnicBackUrl,
          verification_status: 'pending',
          experience,
          selfie_url: selfieUrl
        });
        await fetchProfile(profileId);
      }
      if (!isMountedRef.current) return;
      setSubmitted(true);
      if (mode === 'onboarding' && onComplete) {
        // Navigation handled by RootNavigation based on profile.role
        onComplete();
      }
    } catch (e: unknown) {
      if (!isMountedRef.current) return;
      logSupabaseError({
        message: (e as Error)?.message
      }, 'Verification submit');
      Alert.alert('Error', (e as Error)?.message || 'Verification could not be submitted. Please try again.');
    } finally {
      if (isMountedRef.current) setLoading(false);
    }
  }, [mode, userId, profile?.id, phone, email, name, serviceType, age, city, cnic, cnicFrontUrl, cnicBackUrl, selfieUrl, experience, createProfileStep, updateProfileStep, fetchProfile, onComplete]);

  // Skip (onboarding only)
  const handleSkip = useCallback(async () => {
    if (mode !== 'onboarding') return;
    setLoading(true);
    try {
      await createProfileStep(userId!, {
        phone: phone ?? undefined,
        email: email ?? undefined,
        name: name ?? undefined,
        serviceType: serviceType ?? undefined,
        age: age ?? undefined,
        city: city ?? undefined,
        cnic: undefined,
        cnicFrontUrl: undefined,
        cnicBackUrl: undefined,
        selfieUrl: undefined
      });
      if (!isMountedRef.current) return;
      setSubmitted(true);
      onComplete?.();
    } catch (e: unknown) {
      if (!isMountedRef.current) return;
      logSupabaseError({
        message: (e as Error)?.message
      }, 'Verification skip');
      Alert.alert('Error', (e as Error)?.message || 'Could not skip. Please try again.');
    } finally {
      if (isMountedRef.current) setLoading(false);
    }
  }, [userId, phone, email, name, serviceType, age, city, createProfileStep, onComplete]);

  // Render per-step
  const renderStep = () => {
    const baseProps = {
      cnic,
      onChangeCnic: (t: string) => setCnic(formatCnic(t)),
      cnicFrontUri,
      cnicFrontUrl,
      cnicFrontUploading,
      cnicBackUri,
      cnicBackUrl,
      cnicBackUploading,
      onPickCnicPhoto: pickCnicPhoto,
      canProceed: canProceedStep1,
      onNext: () => canProceedStep1 && setStep(2)
    };
    switch (step) {
      case 1:
        return <CnicStep {...baseProps} />;
      case 2:
        return <PhoneStep phone={phoneNumber} onChangePhone={setPhoneNumber} onNext={() => canProceedStep2 && setStep(3)} />;
      case 3:
        return <ExperienceStep experience={experience} onSelectExperience={setExperience} onNext={() => canProceedStep3 && setStep(4)} />;
      case 4:
        return <SelfieStep selfieUri={selfieUri} selfieUrl={selfieUrl} selfieUploading={selfieUploading} onTakeSelfie={takeSelfie} onRetake={retakeSelfie} onNext={() => canProceedStep4 && setStep(5)} />;
      case 5:
        return <ConfirmStep cnic={cnic} phone={phoneNumber} serviceType={serviceType} experience={experience} selfieUrl={selfieUrl} loading={loading} onSubmit={handleSubmit} />;
      default:
        return null;
    }
  };

  // Submitted / Pending / Verified states
  if (submitted || profile?.verification_status === 'pending') {
    return <View style={styles.centered}>
        <Icon name="clock" size={64} color="warning" style={styles.successIcon} />
        <Text style={styles.successTitle}>Verification Submitted</Text>
        <Text style={styles.successDesc}>Admin will review it within 24-48 hours. You can keep using the app until then.</Text>
        <Button variant="outline" onPress={onBack ?? (() => {})} style={{
        marginTop: spacing.lg,
        width: 200
      }}>
          Go Back
        </Button>
      </View>;
  }
  if (profile?.is_verified) {
    return <View style={styles.centered}>
        <Icon name="check-circle" size={64} color="success" style={styles.successIcon} />
        <Text style={styles.successTitle}>You Are Verified</Text>
        <Text style={styles.successDesc}>Your account has been approved. You can now accept bookings.</Text>
      </View>;
  }
  return <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView style={styles.scroll} contentContainerStyle={{
      paddingBottom: spacing.xxxl + spacing.lg
    }}>
        <OfflineBanner />
        {mode === 'onboarding' ? <View style={styles.header}>
            <Text style={styles.stepIndicator}>Step 7 of 7</Text>
            <Text style={styles.headerTitle}>Complete Verification</Text>
            <Text style={styles.headerSub}>Verify your CNIC, selfie, and details</Text>
          </View> : <View style={styles.header}>
            <Text style={styles.stepIndicator}>Worker Verification</Text>
            <Text style={styles.headerTitle}>Confirm Your Identity</Text>
            <Text style={styles.headerSub}>Share your CNIC, selfie, and experience details</Text>
          </View>}

        <Card style={styles.card}>
          <View style={styles.progress}>
            {[1, 2, 3, 4, 5].map(s => <View key={s} style={[styles.stepDot, step >= s && styles.stepDotActive]} />)}
          </View>
          {renderStep()}
        </Card>

        {mode === 'onboarding' && <TouchableOpacity style={styles.skipBtn} onPress={handleSkip} disabled={loading}>
            <Text style={styles.skipText}>Skip For Now →</Text>
          </TouchableOpacity>}

        {mode === 'reverify' && onBack && <TouchableOpacity style={styles.backLink} onPress={onBack} disabled={loading}>
            <Text style={styles.backText}>← Back</Text>
          </TouchableOpacity>}
      </ScrollView>
    </KeyboardAvoidingView>;
}
const createStyles = colors => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface.background
  },
  scroll: {
    flex: 1
  },
  header: {
    padding: spacing.xxl,
    alignItems: 'center',
    marginBottom: spacing.md
  },
  stepIndicator: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.brand.default,
    marginBottom: spacing.xs
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.text.primary,
    marginBottom: spacing.xs
  },
  headerSub: {
    fontSize: 14,
    color: colors.text.secondary
  },
  card: {
    borderRadius: radii.xl,
    padding: spacing.xl,
    marginHorizontal: spacing.xl
  },
  progress: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.sm,
    marginBottom: spacing.xl
  },
  stepDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.surface.border
  },
  stepDotActive: {
    backgroundColor: colors.brand.default
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xxl
  },
  successIcon: {
    marginBottom: spacing.md
  },
  successTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.text.primary,
    marginBottom: spacing.xs
  },
  successDesc: {
    fontSize: 14,
    color: colors.text.secondary,
    textAlign: 'center',
    marginBottom: spacing.xl,
    maxWidth: 300
  },
  skipBtn: {
    alignItems: 'center',
    marginTop: spacing.lg,
    marginHorizontal: spacing.xl
  },
  skipText: {
    color: colors.text.secondary,
    fontWeight: '600'
  },
  backLink: {
    alignItems: 'center',
    marginTop: spacing.lg
  },
  backText: {
    color: colors.brand.default,
    fontWeight: '700'
  }
});
import { TouchableOpacity } from 'react-native';