import React, { useState, useEffect, useCallback } from 'react';
import {
  View, StyleSheet, Alert,
  KeyboardAvoidingView, Platform, ScrollView
} from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { fetchPlatformSettings, getEnabledCities } from '../../lib/settings';
import { getUserFriendlyMessage } from '../../utils/errors';
import { Card, Button, LoadingState, ErrorState, OptionCard } from '../../components/ui';
import AuthLogo from '../../components/auth/AuthLogo';
import OfflineBanner from '../../components/OfflineBanner';
import { colors, spacing, radii } from '../../theme/tokens';

export default function CitySelectionScreen({ route, navigation }) {
  const { userId, phone, email, serviceType, name, age, role, isNewUser } = route.params || {};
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

  const { updateProfileStep } = useAuth();

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const isWorker = role === 'worker';

  const handleContinue = async () => {
    if (!city) {
      Alert.alert('Zariya', 'Apna shehar select karein');
      return;
    }
    setLoading(true);
    try {
      await updateProfileStep(userId, { city });
      if (isWorker) {
        navigation.navigate('CnicScreen', { userId, phone, email, serviceType, name, age, city, isNewUser });
      } else {
        navigation.navigate('CompleteProfileCustomer', { userId, phone, email, name, city, isNewUser });
      }
    } catch (e) {
      Alert.alert('Error', getUserFriendlyMessage(e));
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
            <LoadingState fullScreen={false} message="Shehar load ho rahe hain..." />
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
          <Text variant="h2" style={styles.cardTitle}>Apna Shehar Select Karein</Text>
          <Text variant="body" color="secondary" style={styles.cardSub}>
            Workers aapke paas milenge
          </Text>

          {citiesError ? (
            <ErrorState fullScreen={false} message="Shehar load nahi ho sake" onRetry={loadSettings} />
          ) : enabledCities.length === 0 ? (
            <View style={styles.emptyState}>
              <Text variant="body" color="secondary" style={{ textAlign: 'center' }}>
                Abhi koi shehar available nahi
              </Text>
            </View>
          ) : (
            <View style={styles.cityGrid}>
              {enabledCities.map(c => (
                <OptionCard
                  key={c}
                  layout="chip"
                  label={c}
                  selected={city === c}
                  onPress={() => setCity(c)}
                />
              ))}
            </View>
          )}

          <Button
            onPress={handleContinue}
            disabled={!city || loading}
            loading={loading}
            style={styles.submitBtn}
          >
            {isWorker ? 'Aage Barhein →' : 'Mukammal Karein ✅'}
          </Button>

          <TouchableOpacity style={styles.backLink} onPress={() => navigation.goBack()}>
            <Text variant="bodyStrong" style={{ color: colors.brand.default }}>← Wapas</Text>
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
  cityGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.lg },
  emptyState: { paddingVertical: spacing.xxxl, alignItems: 'center' },
  submitBtn: { marginBottom: spacing.md },
  backLink: { alignItems: 'center', marginTop: spacing.md },
});