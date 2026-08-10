import React, { useState } from 'react';
import {
  View, TextInput, TouchableOpacity,
  StyleSheet, Alert, KeyboardAvoidingView, Platform, ScrollView,
  Image, ActivityIndicator
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useAuth } from '../../context';
import { getUserFriendlyMessage } from '../../utils/errors';
import { supabase } from '../../lib/supabase';
import { Text, Card, Button, LoadingState, Icon } from '../../components/ui';
import AuthLogo from '../../components/auth/AuthLogo';
import OfflineBanner from '../../components/OfflineBanner';
import { colors, spacing, radii } from '../../theme/tokens';
import { useTranslation } from '../../i18n';
import { useScreenTracking } from '../../hooks/useScreenTracking';
import { compressWithPreset, MAX_UPLOAD_BYTES } from '../../utils/imageCompression';
import { retryAsync } from '../../utils/retry';

const CNIC_REGEX = /^\d{5}-\d{7}-\d$/;

export default function CnicScreen({ route, navigation }) {
  const { t } = useTranslation();
  const { reportLoaded } = useScreenTracking('Cnic');
  const { userId, phone, email, serviceType, name, age, city, role, isNewUser, provider } = route.params || {};
  const [cnic, setCnic] = useState('');
  // Per-photo state: local preview uri, uploaded storage path (null until
  // upload succeeds), and independent uploading/error flags — each photo
  // uploads on its own as soon as it's picked, instead of a batch upload
  // at submit time.
  const [cnicFrontUri, setCnicFrontUri] = useState(null);
  const [cnicFrontPath, setCnicFrontPath] = useState(null);
  const [cnicFrontUploading, setCnicFrontUploading] = useState(false);
  const [cnicFrontError, setCnicFrontError] = useState(false);
  const [cnicBackUri, setCnicBackUri] = useState(null);
  const [cnicBackPath, setCnicBackPath] = useState(null);
  const [cnicBackUploading, setCnicBackUploading] = useState(false);
  const [cnicBackError, setCnicBackError] = useState(false);
  const [selfieUri, setSelfieUri] = useState(null);
  const [selfiePath, setSelfiePath] = useState(null);
  const [selfieUploading, setSelfieUploading] = useState(false);
  const [selfieError, setSelfieError] = useState(false);
  const [loading, setLoading] = useState(false);
  const { createProfileStep } = useAuth();

  const anyUploading = cnicFrontUploading || cnicBackUploading || selfieUploading;

  // side/type is 'front' | 'back' | 'selfie'. Compresses with the existing
  // preset, then uploads immediately to a deterministic fixed path
  // ({userId}/cnic_front.jpg, {userId}/cnic_back.jpg, {userId}/selfie.jpg —
  // same convention VerificationScreen.js uses for {profile.id}, and here
  // userId IS the future profile.id) with upsert:true so a retake/retry
  // safely replaces the previous file.
  const uploadPhoto = async (type, localUri) => {
    const setUri = type === 'front' ? setCnicFrontUri : type === 'back' ? setCnicBackUri : setSelfieUri;
    const setPath = type === 'front' ? setCnicFrontPath : type === 'back' ? setCnicBackPath : setSelfiePath;
    const setUploading = type === 'front' ? setCnicFrontUploading : type === 'back' ? setCnicBackUploading : setSelfieUploading;
    const setError = type === 'front' ? setCnicFrontError : type === 'back' ? setCnicBackError : setSelfieError;

    setUri(localUri);
    setPath(null);
    setError(false);
    setUploading(true);
    try {
      const preset = type === 'selfie' ? 'selfie' : 'cnic';
      const compressed = await compressWithPreset(localUri, preset);
      if (compressed.size > 0 && compressed.size > MAX_UPLOAD_BYTES) {
        setError(true);
        Alert.alert(t('common.error'), t('cnic.fileTooLarge'));
        return;
      }
      const fileName = type === 'front' ? 'cnic_front' : type === 'back' ? 'cnic_back' : 'selfie';
      const path = `${userId}/${fileName}.jpg`;

      const { error } = await retryAsync(async () => {
        // Use ArrayBuffer instead of Blob — more reliable in React Native.
        const response = await fetch(compressed.uri);
        const arrayBuffer = await response.arrayBuffer();
        return supabase.storage
          .from('verification-docs')
          .upload(path, arrayBuffer, { contentType: 'image/jpeg', upsert: true });
      }, 3);

      if (error) throw error;
      setPath(path);
    } catch (e) {
      setError(true);
      Alert.alert(t('common.error'), getUserFriendlyMessage(e));
    } finally {
      setUploading(false);
    }
  };

  const pickImage = async (type) => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.8,
      });
      if (!result.canceled && result.assets[0]) {
        await uploadPhoto(type, result.assets[0].uri);
      }
    } catch (e) {
      Alert.alert(t('common.error'), t('cnic.imageSelectFailed'));
    }
  };

  const takePhoto = async (type) => {
    try {
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: false,
        quality: 0.8,
      });
      if (!result.canceled && result.assets[0]) {
        await uploadPhoto(type, result.assets[0].uri);
      }
    } catch (e) {
      Alert.alert(t('common.error'), t('cnic.cameraFailed'));
    }
  };

  const showImageOptions = (type) => {
    Alert.alert(
      type === 'selfie' ? t('cnic.selfieTitle') : `${t('cnic.cnicTitle')} ${type === 'front' ? t('cnic.frontLabel') : t('cnic.backLabel')}`,
      t('cnic.howToAdd'),
      [
        { text: t('cnic.cameraOption'), onPress: () => takePhoto(type) },
        { text: t('cnic.galleryOption'), onPress: () => pickImage(type) },
        { text: t('common.cancel'), style: 'cancel' },
      ]
    );
  };

  const handleComplete = async () => {
    const trimmed = cnic.trim();

    if (trimmed && !CNIC_REGEX.test(trimmed)) {
      Alert.alert(t('common.appName'), t('cnic.invalidFormat'));
      return;
    }

    setLoading(true);
    try {
      // Photos already uploaded individually as they were picked — just
      // use whichever fixed-path uploads succeeded.
      await createProfileStep(userId, {
        phone,
        email,
        name,
        role: role || 'worker',
        serviceType,
        age,
        city,
        cnic: trimmed || null,
        cnicFrontUrl: cnicFrontPath,
        cnicBackUrl: cnicBackPath,
        selfieUrl: selfiePath,
        provider,
      });

      // RootNavigation handles routing based on role
    } catch (e) {
      Alert.alert(t('common.error'), getUserFriendlyMessage(e));
    } finally {
      setLoading(false);
    }
  };

  const handleSkip = async () => {
    setLoading(true);
    try {
      await createProfileStep(userId, {
        phone,
        email,
        name,
        role: role || 'worker',
        serviceType,
        age,
        city,
        cnic: null,
        cnicFrontUrl: null,
        cnicBackUrl: null,
        selfieUrl: null,
        provider,
      });
    } catch (e) {
      Alert.alert(t('common.error'), getUserFriendlyMessage(e));
    } finally {
      setLoading(false);
    }
  };

  const renderImagePicker = ({ label, uri, uploading, uploaded, onPress }) => (
    <TouchableOpacity style={[styles.imageBox, uri && styles.imageBoxFilled]} onPress={onPress} disabled={uploading}>
      {uploading ? (
        <ActivityIndicator color={colors.brand.default} size="small" />
      ) : uri ? (
        <Image source={{ uri }} style={styles.pickedImage} />
      ) : (
        <>
          <Icon name="camera" size="lg" color="muted" style={{ marginBottom: 4 }} />
          <Text style={styles.imageLabel}>{label}</Text>
          <Text style={styles.imageHint}>{t('cnic.tapToAdd')}</Text>
        </>
      )}
    </TouchableOpacity>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={styles.inner}>
        <AuthLogo size="sm" />

        <Card style={styles.card}>
          <Text variant="h2" style={styles.cardTitle}>{t('cnic.screenTitle')}</Text>
          <Text variant="body" color="secondary" style={styles.cardSub}>
            {t('cnic.screenSubtitle')}
          </Text>

          <Text variant="label" style={styles.label}>{t('cnic.numberLabel')}</Text>
          <TextInput
            style={styles.input}
            placeholder={t('cnic.numberPlaceholder')}
            value={cnic}
            onChangeText={setCnic}
            placeholderTextColor={colors.text.muted}
            keyboardType="default"
            autoCapitalize="none"
          />

          <View style={styles.guideRow}>
            <Icon name="credit-card" size="xs" color="secondary" />
            <Text variant="caption" style={styles.guideCaption}> {t('cnic.frameGuide')}</Text>
          </View>

          <View style={styles.section}>
            <Text variant="label" style={styles.label}>{t('cnic.frontLabel')}</Text>
            {renderImagePicker({
              label: t('cnic.frontLabel'), uri: cnicFrontUri, uploading: cnicFrontUploading,
              uploaded: !!cnicFrontPath, onPress: () => showImageOptions('front'),
            })}
            {cnicFrontError && <Text style={styles.errorHint}>{t('cnic.uploadFailed')}</Text>}
            {!!cnicFrontPath && !cnicFrontUploading && (
              <TouchableOpacity onPress={() => showImageOptions('front')}>
                <Text style={styles.retakeText}>{t('cnic.retake')}</Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.section}>
            <Text variant="label" style={styles.label}>{t('cnic.backLabel')}</Text>
            {renderImagePicker({
              label: t('cnic.backLabel'), uri: cnicBackUri, uploading: cnicBackUploading,
              uploaded: !!cnicBackPath, onPress: () => showImageOptions('back'),
            })}
            {cnicBackError && <Text style={styles.errorHint}>{t('cnic.uploadFailed')}</Text>}
            {!!cnicBackPath && !cnicBackUploading && (
              <TouchableOpacity onPress={() => showImageOptions('back')}>
                <Text style={styles.retakeText}>{t('cnic.retake')}</Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.section}>
            <Text variant="label" style={styles.label}>{t('cnic.selfieLabel')}</Text>
            {renderImagePicker({
              label: t('cnic.selfieLabel'), uri: selfieUri, uploading: selfieUploading,
              uploaded: !!selfiePath, onPress: () => showImageOptions('selfie'),
            })}
            {selfieError && <Text style={styles.errorHint}>{t('cnic.uploadFailed')}</Text>}
            {!!selfiePath && !selfieUploading && (
              <TouchableOpacity onPress={() => showImageOptions('selfie')}>
                <Text style={styles.retakeText}>{t('cnic.retake')}</Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.infoBox}>
            <Text style={styles.infoIcon}>ℹ️</Text>
            <Text variant="caption" style={{ flex: 1, color: colors.semantic.info, lineHeight: 18 }}>
              {t('cnic.optionalInfo')}
            </Text>
          </View>

          <Button
            onPress={handleComplete}
            disabled={loading || anyUploading}
            loading={loading}
            style={styles.submitBtn}
          >
            {anyUploading ? t('cnic.uploading') : t('cnic.completeButton')}
          </Button>

          <TouchableOpacity style={styles.skipBtn} onPress={handleSkip} disabled={loading}>
            <Text variant="body" style={{ color: colors.text.secondary }}>{t('cnic.skipButton')}</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.backLink} onPress={() => navigation.goBack()}>
            <Text variant="bodyStrong" style={{ color: colors.brand.default }}>{t('auth.backButton')}</Text>
          </TouchableOpacity>
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface.dark },
  inner: { padding: spacing.xxl, paddingBottom: spacing.xxxl + spacing.lg },
  card: { borderRadius: radii.xl, padding: spacing.xxl },
  cardTitle: { marginBottom: spacing.xs },
  cardSub: { marginBottom: spacing.xl, lineHeight: 20 },
  label: { marginBottom: spacing.xs },
  input: {
    backgroundColor: colors.surface.background, borderRadius: radii.md, padding: spacing.lg,
    fontSize: 15, color: colors.text.primary, marginBottom: spacing.lg,
    borderWidth: 1, borderColor: colors.surface.border,
  },
  section: { marginBottom: spacing.lg },
  imageBox: {
    width: 120, height: 90, borderRadius: radii.md,
    backgroundColor: colors.surface.background, borderWidth: 2, borderColor: colors.surface.border,
    borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center',
    gap: spacing.xs,
  },
  imageBoxFilled: { borderStyle: 'solid', borderColor: colors.brand.default },
  pickedImage: { width: '100%', height: '100%', borderRadius: radii.md },
  imageIcon: { fontSize: 24 },
  imageLabel: { fontWeight: '600' },
  imageHint: { fontSize: 10 },
  errorHint: { fontSize: 11, color: colors.semantic.danger, marginTop: spacing.xs, fontWeight: '600' },
  retakeText: { fontSize: 11, color: colors.brand.default, fontWeight: '700', marginTop: spacing.xs },
  guideRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  guideCaption: { color: colors.text.secondary },
  infoBox: {
    flexDirection: 'row', gap: spacing.sm,
    backgroundColor: colors.semantic.infoLight, borderRadius: radii.md,
    padding: spacing.md, marginBottom: spacing.lg,
    borderWidth: 1, borderColor: colors.semantic.info + '33',
  },
  infoIcon: { fontSize: 16 },
  submitBtn: { marginBottom: spacing.md },
  skipBtn: { alignItems: 'center', marginBottom: spacing.md },
  backLink: { alignItems: 'center', marginTop: spacing.md },
});