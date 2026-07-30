import React, { useState } from 'react';
import {
  View, TextInput, TouchableOpacity,
  StyleSheet, Alert,
  KeyboardAvoidingView, Platform, ScrollView
} from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { handleSupabaseError } from '../../utils/errors';
import { fetchPlatformSettings, getEnabledCities } from '../../lib/settings';
import { fetchServices } from '../../lib/services';
import { Text, Card, Button, LoadingState } from '../../components/ui';
import AuthLogo from '../../components/auth/AuthLogo';
import OptionCard from '../../components/auth/OptionCard';
import OfflineBanner from '../../components/OfflineBanner';
import { colors, spacing, radii } from '../../theme/tokens';

// ─── CompleteProfileScreen ────────────────────────────────────────────────
// Shown after a BRAND NEW sign-in via Google, Facebook, or Email OTP (no
// existing profile row). Replaces the old GooglePhoneScreen, which only
// ever created customer profiles. Now handles both roles:
//   - Customer → straight to city, done
//   - Worker   → city + service type, then normal WorkerStack routing
//                takes over and shows the existing verification banner/flow
//                (CNIC + selfie) same as a phone-signup worker.
// Phone stays null / show_phone false for all of these — no phone on file.
// ─────────────────────────────────────────────────────────────────────────
export default function CompleteProfileScreen({ route, navigation }) {
  const { userId, name: prefillName, email, provider } = route.params || {};
  const { completeOAuthProfile } = useAuth();

  const [role, setRole] = useState(null); // null until chosen
  const [name, setName] = useState(prefillName || '');
  const [city, setCity] = useState('');
  const [serviceType, setServiceType] = useState('');
  const [enabledCities, setEnabledCities] = useState([]);
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(false);
  const [dataLoading, setDataLoading] = useState(true);

  React.useEffect(() => {
    Promise.all([fetchPlatformSettings(), fetchServices()])
      .then(([s, svcs]) => {
        setEnabledCities(getEnabledCities(s));
        setServices(svcs);
        setDataLoading(false);
      })
      .catch(() => {
        setEnabledCities(['Karachi', 'Lahore', 'Islamabad / Rawalpindi']);
        setDataLoading(false);
      });
  }, []);

  const canSubmit = name.trim() && city && (role === 'customer' || (role === 'worker' && serviceType));

  const handleComplete = async () => {
    if (!name.trim()) { Alert.alert('Zariya', 'Naam likhein'); return; }
    if (name.trim().length < 2) { Alert.alert('Zariya', 'Sahi naam likhein'); return; }
    if (!city) { Alert.alert('Zariya', 'Shehar select karein'); return; }
    if (role === 'worker' && !serviceType) { Alert.alert('Zariya', 'Apni service select karein'); return; }

    setLoading(true);
    try {
      await completeOAuthProfile(userId, {
        name: name.trim(), email, city, role, serviceType, provider,
      });
      // Navigation automatically handle hoga RootNavigation mein
      // (worker → WorkerStack, jahan verification banner already dikhta hai)
    } catch (e) {
      handleSupabaseError({ message: e?.message }, 'Profile setup karte waqt');
    } finally {
      setLoading(false);
    }
  };

  if (!role) {
    return (
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView style={styles.container} contentContainerStyle={styles.inner}>
          <AuthLogo size="sm" />
          <Card style={styles.card}>
            <Text variant="h2" style={styles.cardTitle}>Ek Qadam Aur! 🎉</Text>
            <Text variant="body" color="secondary" style={styles.cardSub}>Aap Customer hain ya Worker?</Text>
            <View style={styles.optionRow}>
              <OptionCard
                layout="block"
                icon="👤"
                label="Customer"
                desc="Service chahiye"
                onPress={() => setRole('customer')}
              />
              <OptionCard
                layout="block"
                icon="🔨"
                label="Worker"
                desc="Kaam karna hai"
                onPress={() => setRole('worker')}
              />
            </View>
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <OfflineBanner />
      <ScrollView style={styles.container} contentContainerStyle={styles.inner}>
        <AuthLogo size="sm" />

        <Card style={styles.card}>
          <Text variant="h2" style={styles.cardTitle}>Ek Qadam Aur! 🎉</Text>
          <Text variant="body" color="secondary" style={styles.cardSub}>Bas yeh bhi bataein:</Text>

          <Text variant="label" style={styles.label}>Naam</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="Apna naam"
            placeholderTextColor={colors.text.muted}
          />

          <Text variant="label" style={styles.label}>Apna Shehar</Text>
          {dataLoading ? (
            <LoadingState fullScreen={false} />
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

          {role === 'worker' && !dataLoading && (
            <View>
              <Text variant="label" style={styles.label}>Apni Service Select Karein</Text>
              {services.map(s => (
                <OptionCard
                  key={s.service_type}
                  layout="row"
                  icon={s.icon}
                  label={s.display_name}
                  selected={serviceType === s.service_type}
                  onPress={() => setServiceType(s.service_type)}
                />
              ))}
            </View>
          )}

          {role === 'customer' && (
            <View style={styles.privacyNote}>
              <Text style={styles.privacyIcon}>🔒</Text>
              <Text variant="caption" style={{ flex: 1, color: colors.semantic.successDark, lineHeight: 18 }}>
                Aapka phone number workers ya kisi ko nahi dikhega — sirf aap dekh saktay hain.
              </Text>
            </View>
          )}

          {role === 'worker' && (
            <View style={styles.infoBox}>
              <Text variant="caption" style={{ color: colors.semantic.info, lineHeight: 18 }}>
                ℹ️ Agle step mein CNIC aur selfie verification hogi taake customers aapko trust kar sakein.
              </Text>
            </View>
          )}

          <Button
            onPress={handleComplete}
            disabled={!canSubmit || loading}
            loading={loading}
            style={styles.submitBtn}
          >
            Shuru Karein →
          </Button>

          <TouchableOpacity style={styles.linkRow} onPress={() => setRole(null)}>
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
  optionRow: { flexDirection: 'row', gap: spacing.md },
  label: { marginBottom: spacing.xs },
  input: {
    backgroundColor: colors.surface.background, borderRadius: radii.md, padding: spacing.lg,
    fontSize: 15, color: colors.text.primary, marginBottom: spacing.lg,
    borderWidth: 1, borderColor: colors.surface.border,
  },
  cityGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.lg },
  privacyNote: {
    flexDirection: 'row', gap: spacing.sm, backgroundColor: colors.semantic.successLight, borderRadius: radii.md,
    padding: spacing.md, marginBottom: spacing.xl, borderWidth: 1, borderColor: colors.semantic.success + '55',
  },
  privacyIcon: { fontSize: 16 },
  infoBox: {
    backgroundColor: colors.semantic.infoLight, borderRadius: radii.md,
    padding: spacing.md, marginBottom: spacing.xl, borderWidth: 1, borderColor: colors.semantic.info + '33',
  },
  submitBtn: { marginBottom: spacing.md },
  linkRow: { flexDirection: 'row', justifyContent: 'center' },
});
