import React, { useState, useEffect, useCallback } from 'react';
import {
  View, TextInput, TouchableOpacity, StyleSheet, Alert,
  KeyboardAvoidingView, Platform, ScrollView
} from 'react-native';
import { useAuth } from '../../context';
import { getUserFriendlyMessage } from '../../utils/errors';
import { fetchPlatformSettings, getEnabledCities } from '../../lib/settings';
import { Text, Card, Button, LoadingState, ErrorState, Icon } from '../../components/ui';
import AuthLogo from '../../components/auth/AuthLogo';
import OptionCard from '../../components/auth/OptionCard';
import OfflineBanner from '../../components/OfflineBanner';
import { colors, spacing, radii } from '../../theme/tokens';
import { useTranslation } from '../../i18n';
import { useScreenTracking } from '../../hooks/useScreenTracking';

export default function CompleteProfileCustomer({ route, navigation }) {
  const { t } = useTranslation();
  const { reportLoaded } = useScreenTracking('CompleteProfileCustomer');
  const { userId, phone, email, name, city, isNewUser } = route.params || {};
  const [nameInput, setNameInput] = useState(name || '');
  const [cityInput, setCityInput] = useState(city || '');
  const [enabledCities, setEnabledCities] = useState([]);
  const [loading, setLoading] = useState(false);
  const [dataLoading, setDataLoading] = useState(true);
  const [citiesError, setCitiesError] = useState(false);
  const { createProfileStep } = useAuth();

  const loadSettings = useCallback(async () => {
    try {
      const s = await fetchPlatformSettings();
      setEnabledCities(getEnabledCities(s));
      setCitiesError(false);
    } catch (e) {
      setEnabledCities(['Karachi', 'Lahore', 'Islamabad / Rawalpindi']);
      setCitiesError(true);
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleComplete = async () => {
    const trimmedName = nameInput.trim();
    if (!trimmedName) {
      Alert.alert(t('common.appName'), t('auth.errors.enterName'));
      return;
    }
    if (trimmedName.length < 2) {
      Alert.alert(t('common.appName'), t('auth.errors.validName'));
      return;
    }
    if (!cityInput) {
      Alert.alert(t('common.appName'), t('auth.errors.selectCity'));
      return;
    }

    setLoading(true);
    try {
      await createProfileStep(userId, {
        name: trimmedName,
        phone,
        email,
        role: 'customer',
        city: cityInput,
      });
      // RootNavigation handles the rest
    } catch (e) {
      Alert.alert(t('common.error'), getUserFriendlyMessage(e));
    } finally {
      setLoading(false);
    }
  };

  if (dataLoading) {
    return (
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView style={styles.container} contentContainerStyle={styles.inner}>
          <AuthLogo size="sm" />
          <Card style={styles.card}>
            <LoadingState fullScreen={false} message={t('auth.loadingCities')} />
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={styles.inner}>
        <AuthLogo size="sm" />

        <Card style={styles.card}>
          <Text variant="h2" style={styles.cardTitle}>{t('auth.completeProfileTitle')}</Text>
          <Text variant="body" color="secondary" style={styles.cardSub}>
            {t('auth.completeProfileSubtitle')}
          </Text>

          <Text variant="label" style={styles.label}>{t('auth.nameLabel')}</Text>
          <View style={styles.inputWrapper}>
            <Icon name="user" size="sm" color="muted" style={styles.inputPrefix} />
            <TextInput
              style={styles.input}
              value={nameInput}
              onChangeText={setNameInput}
              placeholder={t('auth.namePlaceholder')}
              placeholderTextColor={colors.text.muted}
              autoCapitalize="words"
            />
          </View>

          <Text variant="label" style={styles.label}>{t('auth.cityLabel')}</Text>
          {citiesError ? (
            <ErrorState fullScreen={false} message={t('auth.citiesLoadFailed')} onRetry={loadSettings} />
          ) : enabledCities.length === 0 ? (
            <View style={styles.emptyState}>
              <Text variant="body" color="secondary" style={{ textAlign: 'center' }}>
                {t('auth.noCitiesAvailable')}
              </Text>
            </View>
          ) : (
            <View style={styles.cityGrid}>
              {enabledCities.map(c => (
                <OptionCard
                  key={c}
                  layout="chip"
                  label={c}
                  selected={cityInput === c}
                  onPress={() => setCityInput(c)}
                />
              ))}
            </View>
          )}

          <View style={styles.privacyNote}>
            <Icon name="lock" size="sm" color={colors.semantic.successDark} style={styles.privacyIcon} />
            <Text variant="caption" style={{ flex: 1, color: colors.semantic.successDark, lineHeight: 18 }}>
              {t('auth.privacyNote')}
            </Text>
          </View>

          <Button
            onPress={handleComplete}
            disabled={!nameInput.trim() || !cityInput || loading}
            loading={loading}
            style={styles.submitBtn}
          >
            {t('auth.completeCustomerButton')}
          </Button>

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
  inputWrapper: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface.background, borderRadius: radii.md, borderWidth: 1, borderColor: colors.surface.border, marginBottom: spacing.lg },
  inputPrefix: { paddingHorizontal: spacing.md, color: colors.text.muted },
  input: {
    flex: 1, padding: spacing.lg, fontSize: 15, color: colors.text.primary, backgroundColor: 'transparent',
  },
  cityGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.lg },
  emptyState: { paddingVertical: spacing.xxxl, alignItems: 'center' },
  privacyNote: {
    flexDirection: 'row', gap: spacing.sm, backgroundColor: colors.semantic.successLight, borderRadius: radii.md,
    padding: spacing.md, marginBottom: spacing.xl, borderWidth: 1, borderColor: colors.semantic.success + '55',
  },
  privacyIcon: { fontSize: 16 },
  submitBtn: { marginBottom: spacing.md },
  backLink: { alignItems: 'center', marginTop: spacing.md },
});