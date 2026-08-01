import React, { useState } from 'react';
import {
  TextInput, TouchableOpacity,
  StyleSheet, Alert,
  KeyboardAvoidingView, Platform, ScrollView
} from 'react-native';
import { useAuth } from '../../context';
import { getUserFriendlyMessage } from '../../utils/errors';
import { Text, Card, Button } from '../../components/ui';
import AuthLogo from '../../components/auth/AuthLogo';
import OfflineBanner from '../../components/OfflineBanner';
import { colors, spacing, radii } from '../../theme/tokens';
import { useTranslation } from '../../i18n';
import { useScreenTracking } from '../../hooks/useScreenTracking';

export default function PhoneOtpScreen({ route, navigation }) {
  const { t } = useTranslation();
  const { reportLoaded } = useScreenTracking('PhoneOtp', { flow: 'signup' });
  const { phone, flow = 'signup', role, userId: existingUserId } = route.params || {};
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const { verifyPhoneOtp, signInWithPhone, sendPhoneOtp } = useAuth();

  const handleVerify = async () => {
    const trimmed = code.trim();
    if (trimmed.length < 6) {
      Alert.alert(t('common.appName'), t('auth.errors.enterCode'));
      return;
    }
    setLoading(true);
    try {
      if (flow === 'login') {
        // For login, use phone + password (password is the OTP in this case)
        // Actually, for login we should verify the OTP and sign in
        const result = await verifyPhoneOtp(phone, trimmed);
        if (result.success && !result.needsProfile) {
          // Already has profile, RootNavigation will handle routing
          return;
        }
        // New user from login flow - shouldn't happen but handle
        if (result.needsProfile) {
          navigation.navigate('ServiceSelection', {
            userId: result.userId,
            phone: result.phone,
            email: result.email,
            isNewUser: true
          });
        }
      } else {
        // Signup flow
        const result = await verifyPhoneOtp(phone, trimmed);
        if (result.success && !result.needsProfile) {
          // Existing user - RootNavigation handles routing
          return;
        }
        if (result.needsProfile) {
          // New user - go to service selection (worker) or city selection (customer)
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
              navigation.navigate('CitySelection', {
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

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled">
        <AuthLogo size="sm" />

        <Card style={styles.card}>
          <Text variant="h3" style={styles.cardTitle}>{t('auth.verifyCodeTitle')}</Text>
          <Text variant="body" color="secondary" style={styles.cardSub}>
            {t('auth.codeSentToPhone', { phone })}
          </Text>

          <Text variant="label" style={styles.label}>{t('auth.codeLabel')}</Text>
          <TextInput
            style={styles.input}
            placeholder={t('auth.codePlaceholder')}
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            maxLength={6}
            placeholderTextColor={colors.text.muted}
            autoFocus
          />

          <Button loading={loading} disabled={loading} onPress={handleVerify} style={styles.submitBtn}>
            {t('auth.verifyButton')}
          </Button>

          <TouchableOpacity style={styles.linkRow} onPress={handleResend} disabled={resending}>
            <Text variant="body" color="secondary">{t('auth.codeNotReceived')}</Text>
            <Text variant="bodyStrong" style={{ color: colors.brand.default }}>
              {resending ? t('auth.resendingCode') : t('auth.resendCode')}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.linkRow} onPress={() => navigation.goBack()}>
            <Text variant="body" color="secondary">{t('auth.backButton')}</Text>
          </TouchableOpacity>
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface.dark },
  inner: { flexGrow: 1, justifyContent: 'center', padding: spacing.xxl },
  card: { borderRadius: radii.xl, padding: spacing.xxl },
  cardTitle: { marginBottom: spacing.xs },
  cardSub: { marginBottom: spacing.xl, lineHeight: 20 },
  label: { marginBottom: spacing.xs },
  input: {
    backgroundColor: colors.surface.background, borderRadius: radii.md, padding: spacing.lg,
    fontSize: 20, letterSpacing: 6, textAlign: 'center', color: colors.text.primary,
    marginBottom: spacing.xl, borderWidth: 1, borderColor: colors.surface.border,
  },
  submitBtn: { marginBottom: spacing.lg },
  linkRow: { flexDirection: 'row', justifyContent: 'center', marginTop: spacing.md },
});