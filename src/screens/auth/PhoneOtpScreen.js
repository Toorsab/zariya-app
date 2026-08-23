import React, { useState } from 'react';
import { TextInput, TouchableOpacity, StyleSheet, Alert, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { useAuth } from '../../context';
import { supabase } from '../../lib/supabase';
import { logSupabaseError } from '../../utils/errors';
import { getUserFriendlyMessage } from '../../utils/errors';
import { Text, Button } from '../../components/ui';
import AuthLogo from '../../components/auth/AuthLogo';
import AuthWizardCard, { authInputStyle } from '../../components/auth/AuthWizardCard';
import OfflineBanner from '../../components/OfflineBanner';
import { spacing, radii } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
import { useTranslation } from '../../i18n';
import { useScreenTracking } from '../../hooks/useScreenTracking';

// Signup-only screen — login never routes here (LoginScreen is phone +
// password straight to signInWithPhone, no OTP step). OTP is only ever
// asked once, the first time an account is created.
export default function PhoneOtpScreen({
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
  } = useScreenTracking('PhoneOtp', {
    flow: 'signup'
  });
  const {
    phone,
    password,
    role
  } = route.params || {};
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const {
    verifyPhoneOtp,
    sendPhoneOtp
  } = useAuth();
  const handleVerify = async () => {
    const trimmed = code.trim();
    if (trimmed.length < 6) {
      Alert.alert(t('common.appName'), t('auth.errors.enterCode'));
      return;
    }
    setLoading(true);
    try {
      const result = await verifyPhoneOtp(phone, trimmed);

      // Save the password chosen on PhoneEntryScreen onto the freshly
      // verified auth user — this is what lets the same phone number +
      // password log back in later without another OTP (signInWithPhone
      // in context/index.tsx). Verifying the OTP already established a
      // session for this user, so updateUser can set it directly.
      if (password) {
        const {
          error: pwError
        } = await supabase.auth.updateUser({
          password
        });
        if (pwError) {
          logSupabaseError(pwError, 'PhoneOtpScreen: setting signup password');
          // Not fatal to the signup flow itself — surface it, but still
          // let the user continue completing their profile. They can set
          // a password later from their profile if this failed.
          Alert.alert(t('common.error'), getUserFriendlyMessage(pwError));
        }
      }
      if (result.success && !result.needsProfile) {
        // Existing user - RootNavigation handles routing
        return;
      }
      if (result.needsProfile) {
        // New user - go to service selection (worker) or complete-profile (customer)
        // We need to know the role. If not provided, ask for it.
        if (role) {
          if (role === 'worker') {
            navigation.navigate('ServiceSelection', {
              userId: result.userId,
              phone: result.phone,
              email: result.email,
              isNewUser: true
            });
          } else {
            // Deferred city — see RoleSelectionScreen.js for the same
            // change and its rationale. Keep both entry points in sync.
            navigation.navigate('CompleteProfileCustomer', {
              userId: result.userId,
              phone: result.phone,
              email: result.email,
              role: 'customer',
              isNewUser: true
            });
          }
        } else {
          // No role selected yet - go to role selection
          navigation.navigate('RoleSelection', {
            userId: result.userId,
            phone: result.phone,
            email: result.email,
            isNewUser: true
          });
        }
      }
    } catch (error) {
      Alert.alert(t('auth.errors.codeWrong'), getUserFriendlyMessage(error));
    } finally {
      setLoading(false);
    }
  };
  const handleResend = async () => {
    setResending(true);
    try {
      await sendPhoneOtp(phone);
      Alert.alert(t('common.appName'), t('auth.codeSent'));
    } catch (error) {
      Alert.alert(t('common.error'), getUserFriendlyMessage(error));
    } finally {
      setResending(false);
    }
  };
  return <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled">
        <AuthLogo size="sm" />

        <AuthWizardCard title={t('auth.verifyCodeTitle')} subtitle={t('auth.codeSentToPhone', {
          phone
        })}>
          <Text variant="label" style={[styles.label, { color: 'rgba(255,255,255,0.55)' }]}>{t('auth.codeLabel')}</Text>
          <TextInput style={[styles.input, authInputStyle, { fontSize: 20, letterSpacing: 6, textAlign: 'center' }]} placeholder={t('auth.codePlaceholder')} value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} placeholderTextColor="rgba(255,255,255,0.35)" autoFocus textContentType="oneTimeCode" autoComplete="sms-otp" />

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

          <TouchableOpacity style={styles.linkRow} onPress={() => navigation.goBack()}>
            <Text variant="body" style={{ color: 'rgba(255,255,255,0.55)' }}>{t('auth.backButton')}</Text>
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
    justifyContent: 'center',
    marginTop: spacing.md
  }
});