import React, { useState } from 'react';
import {
  View, TextInput, TouchableOpacity,
  StyleSheet, Alert, KeyboardAvoidingView, Platform, ScrollView,
  Image
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useAuth } from '../../context';
import { getUserFriendlyMessage } from '../../utils/errors';
import { supabase } from '../../lib/supabase';
import { Text, Card, Button, LoadingState } from '../../components/ui';
import AuthLogo from '../../components/auth/AuthLogo';
import OfflineBanner from '../../components/OfflineBanner';
import { colors, spacing, radii } from '../../theme/tokens';
import { useTranslation } from '../../i18n';
import { useScreenTracking } from '../../hooks/useScreenTracking';

const CNIC_REGEX = /^\d{5}-\d{7}-\d$/;

export default function CnicScreen({ route, navigation }) {
  const { t } = useTranslation();
  const { reportLoaded } = useScreenTracking('Cnic');
  const { userId, phone, email, serviceType, name, age, city, role, isNewUser } = route.params || {};
  const [cnic, setCnic] = useState('');
  const [cnicFront, setCnicFront] = useState(null);
  const [cnicBack, setCnicBack] = useState(null);
  const [selfie, setSelfie] = useState(null);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const { createProfileStep } = useAuth();

  const pickImage = async (type) => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });
      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        if (type === 'front') setCnicFront({ uri: asset.uri });
        else if (type === 'back') setCnicBack({ uri: asset.uri });
        else if (type === 'selfie') setSelfie({ uri: asset.uri });
      }
    } catch (e) {
      Alert.alert(t('common.error'), t('cnic.imageSelectFailed'));
    }
  };

  const takePhoto = async (type) => {
    try {
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });
      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        if (type === 'front') setCnicFront({ uri: asset.uri });
        else if (type === 'back') setCnicBack({ uri: asset.uri });
        else if (type === 'selfie') setSelfie({ uri: asset.uri });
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

  const uploadImage = async (localUri, folder, fileName) => {
    try {
      const response = await fetch(localUri);
      const arrayBuffer = await response.arrayBuffer();
      const path = `${folder}/${userId}/${fileName}.jpg`;

      const { error } = await supabase.storage
        .from('verification-docs')
        .upload(path, arrayBuffer, { contentType: 'image/jpeg', upsert: true });

      if (error) throw error;
      return path;
    } catch (e) {
      throw new Error('Upload failed: ' + e?.message);
    }
  };

  const handleComplete = async () => {
    const trimmed = cnic.trim();

    if (trimmed && !CNIC_REGEX.test(trimmed)) {
      Alert.alert(t('common.appName'), t('cnic.invalidFormat'));
      return;
    }

    setLoading(true);
    setUploading(true);

    try {
      let frontUrl = null;
      let backUrl = null;
      let selfieUrl = null;

      if (cnicFront) {
        frontUrl = await uploadImage(cnicFront.uri, 'cnic_front', `front_${Date.now()}`);
      }
      if (cnicBack) {
        backUrl = await uploadImage(cnicBack.uri, 'cnic_back', `back_${Date.now()}`);
      }
      if (selfie) {
        selfieUrl = await uploadImage(selfie.uri, 'selfie', `selfie_${Date.now()}`);
      }

      setUploading(false);

      await createProfileStep(userId, {
        phone,
        email,
        name,
        role: role || 'worker',
        serviceType,
        age,
        city,
        cnic: trimmed || null,
        cnicFrontUrl: frontUrl,
        cnicBackUrl: backUrl,
        selfieUrl: selfieUrl,
      });

      // RootNavigation handles routing based on role
    } catch (e) {
      Alert.alert(t('common.error'), getUserFriendlyMessage(e));
    } finally {
      setLoading(false);
      setUploading(false);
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
      });
    } catch (e) {
      Alert.alert(t('common.error'), getUserFriendlyMessage(e));
    } finally {
      setLoading(false);
    }
  };

  const renderImagePicker = ({ label, image, onPress }) => (
    <TouchableOpacity style={[styles.imageBox, image && styles.imageBoxFilled]} onPress={onPress}>
      {image ? (
        <Image source={{ uri: image.uri }} style={styles.pickedImage} />
      ) : (
        <>
          <Text style={styles.imageIcon}>📷</Text>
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

          <View style={styles.section}>
            <Text variant="label" style={styles.label}>{t('cnic.frontLabel')}</Text>
            {renderImagePicker({ label: t('cnic.frontLabel'), image: cnicFront, onPress: () => showImageOptions('front') })}
          </View>

          <View style={styles.section}>
            <Text variant="label" style={styles.label}>{t('cnic.backLabel')}</Text>
            {renderImagePicker({ label: t('cnic.backLabel'), image: cnicBack, onPress: () => showImageOptions('back') })}
          </View>

          <View style={styles.section}>
            <Text variant="label" style={styles.label}>{t('cnic.selfieLabel')}</Text>
            {renderImagePicker({ label: t('cnic.selfieLabel'), image: selfie, onPress: () => showImageOptions('selfie') })}
          </View>

          <View style={styles.infoBox}>
            <Text style={styles.infoIcon}>ℹ️</Text>
            <Text variant="caption" style={{ flex: 1, color: colors.semantic.info, lineHeight: 18 }}>
              {t('cnic.optionalInfo')}
            </Text>
          </View>

          <Button
            onPress={handleComplete}
            disabled={loading}
            loading={loading || uploading}
            style={styles.submitBtn}
          >
            {uploading ? t('cnic.uploading') : t('cnic.completeButton')}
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