import React, { useState } from 'react';
import {
  TextInput, TouchableOpacity,
  StyleSheet, Alert,
  KeyboardAvoidingView, Platform, ScrollView
} from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { getUserFriendlyMessage } from '../../utils/errors';
import { Text, Card, Button } from '../../components/ui';
import AuthLogo from '../../components/auth/AuthLogo';
import OfflineBanner from '../../components/OfflineBanner';
import { colors, spacing, radii } from '../../theme/tokens';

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
export default function VerifyOtpScreen({ route, navigation }) {
  const { email, mode = 'signup' } = route.params || {};
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const { verifyEmailOtp, sendEmailOtp, verifySignupOtp, resendSignupOtp } = useAuth();

  const handleVerify = async () => {
    if (code.trim().length < 6) {
      Alert.alert('Zariya', '6-digit code likhein'); return;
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
          provider: result.provider,
        });
      }
      // Agar needsProfile false hai to RootNavigation automatically sahi stack show karega
    } catch (error) {
      Alert.alert('Code Ghalat Hai', getUserFriendlyMessage(error));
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
      Alert.alert('Zariya', 'Naya code bhej diya gaya');
    } catch (error) {
      Alert.alert('Error', getUserFriendlyMessage(error));
    } finally {
      setResending(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <OfflineBanner />
      <ScrollView style={styles.container} contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled">
        <AuthLogo size="sm" />

        <Card style={styles.card}>
          <Text variant="h3" style={styles.cardTitle}>Code Verify Karein</Text>
          <Text variant="body" color="secondary" style={styles.cardSub}>
            {email} par 6-digit code bheja gaya hai
          </Text>

          <Text variant="label" style={styles.label}>Code</Text>
          <TextInput
            style={styles.input}
            placeholder="000000"
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            maxLength={6}
            placeholderTextColor={colors.text.muted}
          />

          <Button loading={loading} disabled={loading} onPress={handleVerify} style={styles.submitBtn}>
            Verify Karein →
          </Button>

          <TouchableOpacity style={styles.linkRow} onPress={handleResend} disabled={resending}>
            <Text variant="body" color="secondary">Code nahi mila? </Text>
            <Text variant="bodyStrong" style={{ color: colors.brand.default }}>
              {resending ? 'Bhej rahe hain...' : 'Dobara Bhejein'}
            </Text>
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
  linkRow: { flexDirection: 'row', justifyContent: 'center' },
});
