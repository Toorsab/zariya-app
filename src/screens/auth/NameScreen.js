import React, { useState } from 'react';
import { View, TextInput, TouchableOpacity, StyleSheet, Alert, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { Text, Button } from '../../components/ui';
import AuthLogo from '../../components/auth/AuthLogo';
import AuthWizardCard, { authInputStyle, authLabelStyle } from '../../components/auth/AuthWizardCard';
import OfflineBanner from '../../components/OfflineBanner';
import { spacing, radii } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
import { useTranslation } from '../../i18n';
import { useScreenTracking } from '../../hooks/useScreenTracking';
export default function NameScreen({
  route,
  navigation
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  const {
    t
  } = useTranslation();
  const {
    reportLoaded
  } = useScreenTracking('Name');
  const {
    userId,
    phone,
    email,
    serviceType,
    role,
    isNewUser,
    provider
  } = route.params || {};
  const [name, setName] = useState(route.params?.name || '');
  const [loading, setLoading] = useState(false);
  const handleContinue = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      Alert.alert(t('common.appName'), t('auth.errors.enterName'));
      return;
    }
    if (trimmed.length < 2) {
      Alert.alert(t('common.appName'), t('auth.errors.validName'));
      return;
    }
    navigation.navigate('AgeScreen', {
      userId,
      phone,
      email,
      serviceType,
      name: trimmed,
      role,
      isNewUser,
      provider
    });
  };
  return <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={styles.inner}>
        <AuthLogo size="sm" />

        <AuthWizardCard title={t('auth.nameScreenTitle')} subtitle={t('auth.nameScreenSubtitle')}>
          <Text variant="label" style={[styles.label, authLabelStyle]}>{t('auth.nameLabel')}</Text>
          <TextInput style={[styles.input, authInputStyle]} placeholder={t('auth.namePlaceholder')} value={name} onChangeText={setName} placeholderTextColor="rgba(255,255,255,0.35)" autoCapitalize="words" autoFocus />

          <Button onPress={handleContinue} disabled={!name.trim() || loading} loading={loading} style={styles.submitBtn}>
            {t('auth.continueButton')}
          </Button>

          <TouchableOpacity style={styles.backLink} onPress={() => navigation.goBack()}>
            <Text variant="bodyStrong" style={{
            color: colors.brand.default
          }}>{t('auth.backButton')}</Text>
          </TouchableOpacity>
        </AuthWizardCard>
      </ScrollView>
    </KeyboardAvoidingView>;
}
const createStyles = colors => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface.dark
  },
  inner: {
    padding: spacing.xxl,
    paddingBottom: spacing.xxxl + spacing.lg
  },
  card: {
    borderRadius: radii.xl,
    padding: spacing.xxl
  },
  cardTitle: {
    marginBottom: spacing.xs
  },
  cardSub: {
    marginBottom: spacing.xl,
    lineHeight: 20
  },
  label: {
    marginBottom: spacing.xs
  },
  input: {
    backgroundColor: colors.surface.background,
    borderRadius: radii.md,
    padding: spacing.lg,
    fontSize: 15,
    color: colors.text.primary,
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: colors.surface.border
  },
  submitBtn: {
    marginBottom: spacing.md
  },
  backLink: {
    alignItems: 'center',
    marginTop: spacing.md
  }
});