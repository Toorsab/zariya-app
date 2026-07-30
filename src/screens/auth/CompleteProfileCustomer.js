import React, { useState, useEffect, useCallback } from 'react';
import {
  View, StyleSheet, Alert,
  KeyboardAvoidingView, Platform, ScrollView
} from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { getUserFriendlyMessage } from '../../utils/errors';
import { fetchPlatformSettings, getEnabledCities } from '../../lib/settings';
import { Text, Card, Button, LoadingState, ErrorState } from '../../components/ui';
import AuthLogo from '../../components/auth/AuthLogo';
import OptionCard from '../../components/auth/OptionCard';
import OfflineBanner from '../../components/OfflineBanner';
import { colors, spacing, radii } from '../../theme/tokens';

export default function CompleteProfileCustomer({ route, navigation }) {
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
      Alert.alert('Zariya', 'Naam likhein');
      return;
    }
    if (trimmedName.length < 2) {
      Alert.alert('Zariya', 'Sahi naam likhein');
      return;
    }
    if (!cityInput) {
      Alert.alert('Zariya', 'Shehar select karein');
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
          <Text variant="h2" style={styles.cardTitle}>Ek Qadam Aur! 🎉</Text>
          <Text variant="body" color="secondary" style={styles.cardSub}>
            Bas yeh bhi bata dein:
          </Text>

          <Text variant="label" style={styles.label}>Naam</Text>
          <View style={styles.inputWrapper}>
            <Text style={styles.inputPrefix}>👤</Text>
            <TextInput
              style={styles.input}
              value={nameInput}
              onChangeText={setNameInput}
              placeholder="Aapka poora naam"
              placeholderTextColor={colors.text.muted}
              autoCapitalize="words"
            />
          </View>

          <Text variant="label" style={styles.label}>Apna Shehar</Text>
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
                  selected={cityInput === c}
                  onPress={() => setCityInput(c)}
                />
              ))}
            </View>
          )}

          <View style={styles.privacyNote}>
            <Text style={styles.privacyIcon}>🔒</Text>
            <Text variant="caption" style={{ flex: 1, color: colors.semantic.successDark, lineHeight: 18 }}>
              Aapka phone number workers ya kisi ko nahi dikhega — sirf aap dekh saktay hain.
            </Text>
          </View>

          <Button
            onPress={handleComplete}
            disabled={!nameInput.trim() || !cityInput || loading}
            loading={loading}
            style={styles.submitBtn}
          >
            Mukammal Karein ✅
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