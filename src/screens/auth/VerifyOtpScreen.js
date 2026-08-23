import React, { useState } from 'react';
import { TextInput, TouchableOpacity, StyleSheet, Alert, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { useAuth } from '../../context';
import { getUserFriendlyMessage } from '../../utils/errors';
import { Text, Button } from '../../components/ui';
import AuthLogo from '../../components/auth/AuthLogo';
import AuthWizardCard, { authInputStyle } from '../../components/auth/AuthWizardCard';
import OfflineBanner from '../../components/OfflineBanner';
import { spacing, radii } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
import { useTranslation } from '../../i18n';
import { useScreenTracking } from '../../hooks/useScreenTracking';

// ─── VerifyOtpScreen ──────────────────────────────────────────────────────
// Two modes, controlled by route.params.mode:
//   'signup' (default) — after RegisterScreen's email path. Confirms the
//      signup via type:'signup' OTP; profile was already fully collected
//      upfront (name/role/city/service), so no CompleteProfile step needed.
//   'login' — legacy passwordless email-login path (LoginScreen no longer
//      calls this as of the password-login change, kept working in case
//      it's needed again — existing profile → RootNavigation takes over;
//      no profile yet → forward to CompleteProfile).
// ────────────────────────────────────────────────────────────────────────
export default function VerifyOtpScreen({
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
  } = useScreenTracking('VerifyOtp', {
    mode: 'signup'
  });
  const {
    email,
    mode = 'signup'
  } = route.params || {};
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const {
    verifyEmailOtp,
    sendEmailOtp,
    verifySignupOtp,
    resendSignupOtp
  } = useAuth();
  const handleVerify = async () => {
    if (code.trim().length < 6) {
      Alert.alert(t('common.appName'), t('auth.errors.enterCode'));
      return;
    }
    setLoading(true);
    try {
      if (mode === 'signup') {
        await verifySignupOtp(email, code.trim());
        // Profile was created with full data at signup time — RootNavigation
        // takes over automatically once the session + profile are set.
        return;
      }
      const result = await verifyEmailOtp(email, code.trim());
      if (result.needsProfile) {
        navigation.navigate('CompleteProfile', {
          userId: result.userId,
          name: result.name,
          email: result.email,
          provider: result.provider
        });
      }
      // Agar needsProfile false hai to RootNavigation automatically sahi stack show karega
    } catch (error) {
      Alert.alert(t('auth.errors.codeWrong'), getUserFriendlyMessage(error));
    } finally {
      setLoading(false);
    }
  };
  const handleResend = async () => {
    setResending(true);
    try {
      if (mode === 'signup') {
        await resendSignupOtp(email);
      } else {
        await sendEmailOtp(email);
      }
      Alert.alert(t('common.appName'), t('auth.codeSent'));
    } catch (error) {
      Alert.alert(t('common.error'), getUserFriendlyMessage(error));
    } finally {
      setResending(false);
    }
  };
  return <KeyboardAvoidingView style={{
    flex: 1
  }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <OfflineBanner />
      <ScrollView style={styles.container} contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled">
        <AuthLogo size="sm" />

        <AuthWizardCard title={t('auth.verifyCodeTitle')} subtitle={t('auth.codeSentToEmail', {
          email
        })}>
          <Text variant="label" style={[styles.label, { color: 'rgba(255,255,255,0.55)' }]}>{t('auth.codeLabel')}</Text>
          <TextInput style={[styles.input, authInputStyle, { fontSize: 20, letterSpacing: 6, textAlign: 'center' }]} placeholder={t('auth.codePlaceholder')} value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} placeholderTextColor="rgba(255,255,255,0.35)" textContentType="oneTimeCode" autoComplete="sms-otp" />

          <Button loading={loading} disabled={loading} onPress={handleVerify} style={styles.submitBtn}>
            {t('auth.verifyButton')}
          </Button>

          <TouchableOpacity style={styles.linkRow} onPress={handleResend} disabled={resending}>
            <Text variant="body" style={{ color: 'rgba(255,255,255,0.55)' }}>{t('auth.codeNotReceived')}</Text>
            <Text variant="bodyStrong" style={{
            color: colors.brand.default
          }}>
              {resending ? t('auth.resendingCode') : t('auth.resendCode')}
            </Text>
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
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.xxl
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
    fontSize: 20,
    letterSpacing: 6,
    textAlign: 'center',
    color: colors.text.primary,
    marginBottom: spacing.xl,
    borderWidth: 1,
    borderColor: colors.surface.border
  },
  submitBtn: {
    marginBottom: spacing.lg
  },
  linkRow: {
    flexDirection: 'row',
    justifyContent: 'center'
  }
});