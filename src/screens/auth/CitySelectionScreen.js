import React, { useState, useEffect, useCallback } from 'react';
import { View, StyleSheet, Alert, TouchableOpacity, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { fetchPlatformSettings, getEnabledCities } from '../../lib/settings';
import { Text, Card, Button, LoadingState, ErrorState } from '../../components/ui';
import OptionCard from '../../components/auth/OptionCard';
import AuthLogo from '../../components/auth/AuthLogo';
import OfflineBanner from '../../components/OfflineBanner';
import { spacing, radii } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
import { useTranslation } from '../../i18n';
import { useScreenTracking } from '../../hooks/useScreenTracking';
export default function CitySelectionScreen({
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
  } = useScreenTracking('CitySelection');
  const {
    userId,
    phone,
    email,
    serviceType,
    name,
    age,
    role,
    isNewUser,
    provider
  } = route.params || {};
  const [enabledCities, setEnabledCities] = useState([]);
  const [city, setCity] = useState('');
  const [loading, setLoading] = useState(false);
  const [dataLoading, setDataLoading] = useState(true);
  const [citiesError, setCitiesError] = useState(false);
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
  const isWorker = role === 'worker';
  const handleContinue = () => {
    if (!city) {
      Alert.alert(t('common.appName'), t('auth.errors.selectCity'));
      return;
    }
    if (isWorker) {
      navigation.navigate('CnicScreen', {
        userId,
        phone,
        email,
        serviceType,
        name,
        age,
        city,
        role,
        isNewUser,
        provider
      });
    } else {
      navigation.navigate('CompleteProfileCustomer', {
        userId,
        phone,
        email,
        name,
        city,
        role,
        isNewUser,
        provider
      });
    }
  };
  if (dataLoading) {
    return <KeyboardAvoidingView style={{
      flex: 1
    }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView style={styles.container} contentContainerStyle={styles.inner}>
          <AuthLogo size="sm" />
          <Card style={styles.card}>
            <LoadingState fullScreen={false} message={t('auth.loadingCities')} />
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>;
  }
  return <KeyboardAvoidingView style={{
    flex: 1
  }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={styles.inner}>
        <AuthLogo size="sm" />

        <Card style={styles.card}>
          <Text variant="h2" style={styles.cardTitle}>{t('auth.cityScreenTitle')}</Text>
          <Text variant="body" color="secondary" style={styles.cardSub}>
            {t('auth.cityScreenSubtitle')}
          </Text>

          {citiesError ? <ErrorState fullScreen={false} message={t('auth.citiesLoadFailed')} onRetry={loadSettings} /> : enabledCities.length === 0 ? <View style={styles.emptyState}>
              <Text variant="body" color="secondary" style={{
            textAlign: 'center'
          }}>
                {t('auth.noCitiesAvailable')}
              </Text>
            </View> : <View style={styles.cityGrid}>
              {enabledCities.map(c => <OptionCard key={c} layout="chip" label={c} selected={city === c} onPress={() => setCity(c)} />)}
            </View>}

          <Button onPress={handleContinue} disabled={!city || loading} loading={loading} style={styles.submitBtn}>
            {isWorker ? t('auth.continueButton') : t('auth.completeCustomerButton')}
          </Button>

          <TouchableOpacity style={styles.backLink} onPress={() => navigation.goBack()}>
            <Text variant="bodyStrong" style={{
            color: colors.brand.default
          }}>{t('auth.backButton')}</Text>
          </TouchableOpacity>
        </Card>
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
  cityGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.lg
  },
  emptyState: {
    paddingVertical: spacing.xxxl,
    alignItems: 'center'
  },
  submitBtn: {
    marginBottom: spacing.md
  },
  backLink: {
    alignItems: 'center',
    marginTop: spacing.md
  }
});