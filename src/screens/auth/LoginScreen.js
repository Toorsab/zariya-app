import React, { useState } from 'react';
import {
  View, TextInput, TouchableOpacity,
  StyleSheet, Alert, ActivityIndicator,
  KeyboardAvoidingView, Platform, ScrollView
} from 'react-native';
import { useAuth } from '../../context';
import { getUserFriendlyMessage } from '../../utils/errors';
import { Text, Card, Button } from '../../components/ui';
import AuthLogo from '../../components/auth/AuthLogo';
import PasswordField from '../../components/auth/PasswordField';
import OfflineBanner from '../../components/OfflineBanner';
import { colors, spacing, radii } from '../../theme/tokens';
import { useTranslation } from '../../i18n';
import { useScreenTracking } from '../../hooks/useScreenTracking';

// Same "03XXXXXXXXX" phone validation used everywhere else in the app
// (RegisterScreen, VerificationScreen). Anything with "@" is treated as
// email; otherwise we validate it as a Pakistani mobile number.
const PHONE_REGEX = /^03\d{9}$/;

export default function LoginScreen({ navigation }) {
  const { t } = useTranslation();
  const { reportLoaded } = useScreenTracking('Login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [fbLoading, setFbLoading] = useState(false);
  const {
    signInWithEmailOrPhone, signInWithGoogle, signInWithFacebook,
  } = useAuth();

  const trimmed = identifier.trim();
  const isEmail = trimmed.includes('@');
  const anyLoading = loading || googleLoading || fbLoading;

  const handleSubmit = async () => {
    if (!trimmed) {
      Alert.alert(t('common.appName'), t('auth.errors.enterEmailOrPhone')); return;
    }
    if (isEmail && !/^\S+@\S+\.\S+$/.test(trimmed)) {
      Alert.alert(t('common.appName'), t('auth.errors.validEmail')); return;
    }
    if (!isEmail && !PHONE_REGEX.test(trimmed)) {
      Alert.alert(t('common.appName'), t('auth.errors.validPhone')); return;
    }
    if (!password) {
      Alert.alert(t('common.appName'), t('auth.errors.enterPassword')); return;
    }
    setLoading(true);
    try { await signInWithEmailOrPhone(trimmed, password); }
    catch (error) { Alert.alert(t('auth.errors.loginFailed'), getUserFriendlyMessage(error)); }
    finally { setLoading(false); }
  };

  const handleGoogleLogin = async () => {
    setGoogleLoading(true);
    try {
      // Client ID is configured server-side in Supabase Dashboard
      // (Authentication → Providers → Google) — not passed from the app.
      const result = await signInWithGoogle();
      if (result.cancelled) return; // User ne cancel kiya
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
      Alert.alert(t('auth.errors.googleLoginError'), getUserFriendlyMessage(error));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleFacebookLogin = async () => {
    setFbLoading(true);
    try {
      // App ID/Secret configured server-side in Supabase Dashboard
      // (Authentication → Providers → Facebook) — not passed from the app.
      const result = await signInWithFacebook();
      if (result.cancelled) return;
      if (result.needsProfile) {
        navigation.navigate('CompleteProfile', {
          userId: result.userId,
          name: result.name,
          email: result.email,
          provider: result.provider,
        });
      }
    } catch (error) {
      Alert.alert(t('auth.errors.facebookLoginError'), getUserFriendlyMessage(error));
    } finally {
      setFbLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled">
        <AuthLogo />

        <Card style={styles.card}>
          <Text variant="h3" style={styles.cardTitle}>{t('auth.loginTitle')}</Text>

          {/* ── Google Sign In ─────────────────────────────────────────── */}
          <TouchableOpacity
            style={styles.googleBtn}
            onPress={handleGoogleLogin}
            disabled={anyLoading}>
            {googleLoading ? (
              <ActivityIndicator color={colors.text.primary} size="small" />
            ) : (
              <>
                <Text style={styles.googleIcon}>G</Text>
                <Text variant="bodyStrong">{t('auth.googleLogin')}</Text>
              </>
            )}
          </TouchableOpacity>

          {/* ── Facebook Sign In ───────────────────────────────────────── */}
          <TouchableOpacity
            style={styles.fbBtn}
            onPress={handleFacebookLogin}
            disabled={anyLoading}>
            {fbLoading ? (
              <ActivityIndicator color={colors.text.inverse} size="small" />
            ) : (
              <>
                <Text style={styles.fbIcon}>f</Text>
                <Text style={{ color: colors.text.inverse, fontSize: 14, fontWeight: '700' }}>
                  {t('auth.facebookLogin')}
                </Text>
              </>
            )}
          </TouchableOpacity>

          {/* Divider */}
          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text variant="caption" color="muted">{t('auth.orDivider')}</Text>
            <View style={styles.dividerLine} />
          </View>

          {/* ── Unified Email / Phone Input ─────────────────────────────── */}
          <Text variant="label" style={styles.label}>{t('auth.emailOrPhoneLabel')}</Text>
          <TextInput
            style={styles.input}
            placeholder={t('auth.emailOrPhonePlaceholder')}
            value={identifier}
            onChangeText={setIdentifier}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholderTextColor={colors.text.muted}
          />

          {/* Password shown for both email and phone now — both are
              password-based login. (Email accounts created before this
              change, if any, won't have a password; there were none in
              production as of this change.) */}
          {trimmed.length > 0 && (
            <PasswordField
              label={t('auth.passwordLabel')}
              placeholder="••••••••"
              value={password}
              onChangeText={setPassword}
            />
          )}

          <Button loading={loading} disabled={anyLoading} onPress={handleSubmit} style={styles.submitBtn}>
            {t('auth.loginButton')}
          </Button>

          <TouchableOpacity style={styles.linkRow} onPress={() => navigation.navigate('PhoneEntry')}>
            <Text variant="body" color="secondary">{t('auth.newAccountPrompt')}</Text>
            <Text variant="bodyStrong" style={{ color: colors.brand.default }}>{t('auth.newAccountLink')}</Text>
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
  cardTitle: { marginBottom: spacing.lg },

  // Google button
  googleBtn: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md, justifyContent: 'center',
    backgroundColor: colors.surface.card, borderRadius: radii.lg, padding: spacing.lg,
    borderWidth: 2, borderColor: colors.surface.border, marginBottom: spacing.md,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08, shadowRadius: 4, elevation: 2,
  },
  googleIcon: {
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: colors.semantic.info, color: colors.text.inverse,
    fontSize: 16, fontWeight: '800',
    textAlign: 'center', lineHeight: 28,
  },

  // Facebook button
  fbBtn: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md, justifyContent: 'center',
    backgroundColor: colors.brand.facebook, borderRadius: radii.lg, padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  fbIcon: {
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: colors.surface.card, color: colors.brand.facebook,
    fontSize: 16, fontWeight: '800',
    textAlign: 'center', lineHeight: 28,
  },

  // Divider
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.lg },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.surface.border },

  label: { marginBottom: spacing.xs },
  input: {
    backgroundColor: colors.surface.background, borderRadius: radii.md, padding: spacing.lg,
    fontSize: 15, color: colors.text.primary, marginBottom: spacing.lg,
    borderWidth: 1, borderColor: colors.surface.border,
  },
  submitBtn: { marginTop: spacing.xs, marginBottom: spacing.lg },
  linkRow: { flexDirection: 'row', justifyContent: 'center' },
});
