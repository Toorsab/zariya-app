import React, { useState } from 'react';
import {
  View, TextInput, TouchableOpacity,
  StyleSheet, Alert,
  KeyboardAvoidingView, Platform, ScrollView
} from 'react-native';
import { useAuth } from '../../context';
import { handleSupabaseError } from '../../utils/errors';
import { fetchPlatformSettings, getEnabledCities } from '../../lib/settings';
import { Text, Card, Button, LoadingState, Icon } from '../../components/ui';
import AuthLogo from '../../components/auth/AuthLogo';
import OptionCard from '../../components/auth/OptionCard';
import OfflineBanner from '../../components/OfflineBanner';
import { colors, spacing, radii } from '../../theme/tokens';
import { useTranslation } from '../../i18n';
import { useScreenTracking } from '../../hooks/useScreenTracking';

// ─── CompleteProfileScreen ────────────────────────────────────────────────
// Shown after a BRAND NEW sign-in via Google, Facebook, or Email OTP (no
// existing profile row). Replaces the old GooglePhoneScreen, which only
// ever created customer profiles. Handles both roles, but not the same way:
//   - Customer → name + city right here, done (short path, unchanged).
//   - Worker   → as soon as "Worker" is picked we hand off to the SAME
//                long wizard phone-signup workers go through —
//                ServiceSelection → Name → Age → CitySelection → Cnic —
//                instead of the old condensed inline fields. This means
//                OAuth workers now also get asked their age and get the
//                CNIC/selfie step during signup itself (previously that
//                only happened later, optionally, via the separate
//                post-signup VerificationScreen). `provider` is threaded
//                through those params so the final createProfileStep call
//                still records 'google'/'facebook' correctly instead of
//                defaulting to 'phone'.
// Phone stays null / show_phone false for all of these — no phone on file.
// ─────────────────────────────────────────────────────────────────────────
export default function CompleteProfileScreen({ route, navigation }) {
  const { t } = useTranslation();
  const { reportLoaded } = useScreenTracking('CompleteProfile');
  const { userId, name: prefillName, email, provider } = route.params || {};
  const { completeOAuthProfile } = useAuth();

  const [role, setRole] = useState(null); // null until chosen
  const [name, setName] = useState(prefillName || '');
  const [city, setCity] = useState('');
  const [enabledCities, setEnabledCities] = useState([]);
  const [loading, setLoading] = useState(false);
  const [dataLoading, setDataLoading] = useState(true);

  React.useEffect(() => {
    fetchPlatformSettings()
      .then((s) => {
        setEnabledCities(getEnabledCities(s));
        setDataLoading(false);
      })
      .catch(() => {
        setEnabledCities(['Karachi', 'Lahore', 'Islamabad / Rawalpindi']);
        setDataLoading(false);
      });
  }, []);

  const handleRoleSelect = (selectedRole) => {
    if (selectedRole === 'worker') {
      // Hand off to the long worker wizard — same screens/params shape as
      // the phone-signup path (see RoleSelectionScreen), minus `phone`.
      navigation.navigate('ServiceSelection', {
        userId, email, name: prefillName, role: 'worker', isNewUser: true, provider,
      });
      return;
    }
    setRole(selectedRole);
  };

  const canSubmit = name.trim() && city;

  const handleComplete = async () => {
    if (!name.trim()) { Alert.alert(t('common.appName'), t('auth.errors.enterName')); return; }
    if (name.trim().length < 2) { Alert.alert(t('common.appName'), t('auth.errors.validName')); return; }
    if (!city) { Alert.alert(t('common.appName'), t('auth.errors.selectCity')); return; }

    setLoading(true);
    try {
      await completeOAuthProfile(userId, {
        name: name.trim(), email, city, role: 'customer', provider,
      });
      // Navigation automatically handle hoga RootNavigation mein
    } catch (e) {
      handleSupabaseError({ message: e?.message }, t('auth.errors.profileSetupFailed'));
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
            <Text variant="h2" style={styles.cardTitle}>{t('auth.completeProfileTitle')}</Text>
            <Text variant="body" color="secondary" style={styles.cardSub}>{t('auth.roleQuestion')}</Text>
            <View style={styles.optionRow}>
              <OptionCard
                layout="block"
                icon="user"
                label={t('auth.roleCustomer')}
                desc={t('auth.roleCustomerDesc')}
                onPress={() => handleRoleSelect('customer')}
              />
              <OptionCard
                layout="block"
                icon="tool"
                label={t('auth.roleWorker')}
                desc={t('auth.roleWorkerDesc')}
                onPress={() => handleRoleSelect('worker')}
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
          <Text variant="h2" style={styles.cardTitle}>{t('auth.completeProfileTitle')}</Text>
          <Text variant="body" color="secondary" style={styles.cardSub}>{t('auth.completeProfileSubtitle')}</Text>

          <Text variant="label" style={styles.label}>{t('auth.nameLabel')}</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder={t('auth.namePlaceholder')}
            placeholderTextColor={colors.text.muted}
          />

          <Text variant="label" style={styles.label}>{t('auth.cityLabel')}</Text>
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

          {/* role is always 'customer' by the time this branch renders —
              picking 'worker' above navigates straight into the long
              wizard (ServiceSelection etc.) and never sets local `role`. */}
          <View style={styles.privacyNote}>
            <Icon name="lock" size="sm" color={colors.semantic.successDark} style={styles.privacyIcon} />
            <Text variant="caption" style={{ flex: 1, color: colors.semantic.successDark, lineHeight: 18 }}>
              {t('auth.privacyNote')}
            </Text>
          </View>

          <Button
            onPress={handleComplete}
            disabled={!canSubmit || loading}
            loading={loading}
            style={styles.submitBtn}
          >
            {t('auth.completeButton')}
          </Button>

          <TouchableOpacity style={styles.linkRow} onPress={() => setRole(null)}>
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
