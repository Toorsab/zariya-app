import React, { useState } from 'react';
import { View, TextInput, TouchableOpacity, StyleSheet, Alert, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { useAuth } from '../../context';
import { getUserFriendlyMessage } from '../../utils/errors';
import { Text, Card, Button } from '../../components/ui';
import AuthLogo from '../../components/auth/AuthLogo';
import OfflineBanner from '../../components/OfflineBanner';
import { spacing, radii } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
import { useTranslation } from '../../i18n';
import { useScreenTracking } from '../../hooks/useScreenTracking';

// AgeScreen is now the FINAL step of the worker signup wizard. The CNIC /
// selfie verification step (CnicScreen) has been removed from the signup
// wizard entirely — workers can still complete that verification any time
// afterwards from their profile (WorkerProfileScreen → "Verification" →
// VerificationScreen/VerificationFlow), which is untouched by this change.
export default function AgeScreen({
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
  } = useScreenTracking('Age');
  const {
    userId,
    phone,
    email,
    serviceType,
    name,
    city,
    role,
    isNewUser,
    provider
  } = route.params || {};
  const [age, setAge] = useState('');
  const [loading, setLoading] = useState(false);
  const {
    createProfileStep
  } = useAuth();
  const handleContinue = async () => {
    const ageNum = parseInt(age.trim(), 10);
    if (!age.trim()) {
      Alert.alert(t('common.appName'), t('auth.errors.enterAge'));
      return;
    }
    if (isNaN(ageNum) || ageNum < 18) {
      Alert.alert(t('common.appName'), t('auth.errors.validAge'));
      return;
    }
    // City selection removed from the worker signup wizard — city is now
    // collected post-signup via WorkerCityPrompt on WorkerHomeScreen
    // instead of blocking the wizard. `city` is intentionally omitted here;
    // createProfileStep() already handles a missing city as `null` (see
    // ProfileProvider.tsx), which the fail-closed matching path in
    // progress_booking_offer_batches() already tolerates — a worker with
    // no city just isn't offered jobs until they set one.
    // (Customers still go through the same deferred pattern — see
    // RoleSelectionScreen's other branch — this change is worker-only.)
    setLoading(true);
    try {
      await createProfileStep(userId, {
        phone,
        email,
        name,
        role: role || 'worker',
        serviceType,
        age: ageNum,
        provider
      });
      // RootNavigation handles routing based on role once the profile
      // is created — no explicit navigation needed here.
    } catch (e) {
      Alert.alert(t('common.error'), getUserFriendlyMessage(e));
    } finally {
      setLoading(false);
    }
  };
  return <KeyboardAvoidingView style={{
    flex: 1
  }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={styles.inner}>
        <AuthLogo size="sm" />

        <Card style={styles.card}>
          <Text variant="h2" style={styles.cardTitle}>{t('auth.ageScreenTitle')}</Text>
          <Text variant="body" color="secondary" style={styles.cardSub}>
            {t('auth.ageScreenSubtitle')}
          </Text>

          <Text variant="label" style={styles.label}>{t('auth.ageLabel')}</Text>
          <TextInput style={styles.input} placeholder={t('auth.agePlaceholder')} value={age} onChangeText={setAge} placeholderTextColor={colors.text.muted} keyboardType="numeric" maxLength={2} autoFocus />

          <Button onPress={handleContinue} disabled={!age.trim() || loading} loading={loading} style={styles.submitBtn}>
            {t('auth.continueButton')}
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
    borderColor: colors.surface.border,
    textAlign: 'center'
  },
  submitBtn: {
    marginBottom: spacing.md
  },
  backLink: {
    alignItems: 'center',
    marginTop: spacing.md
  }
});