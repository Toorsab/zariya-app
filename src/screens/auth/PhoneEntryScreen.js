import React, { useState, useRef } from 'react';
import {
  View, TextInput, TouchableOpacity,
  StyleSheet, Alert, ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, Animated,
} from 'react-native';
import { useAuth } from '../../context';
import { getUserFriendlyMessage } from '../../utils/errors';
import { Text, Card, Button } from '../../components/ui';
import AuthLogo from '../../components/auth/AuthLogo';
import PasswordField from '../../components/auth/PasswordField';
import OfflineBanner from '../../components/OfflineBanner';
import { colors, spacing, radii, motion, controlHeights } from '../../theme/tokens';
import { useTranslation } from '../../i18n';
import { useScreenTracking } from '../../hooks/useScreenTracking';

const PHONE_REGEX = /^03\d{9}$/;
// BUG FIX: was 6 — Supabase's actual password policy requires 8 (see the
// "password should be at least" mapping in utils/errors.ts). A 6-7 char
// password used to pass this check and only get rejected later, after the
// user had already gone through the OTP flow.
const MIN_PASSWORD_LENGTH = 8;

export default function PhoneEntryScreen({ navigation, route }) {
  const { t } = useTranslation();
  const { reportLoaded } = useScreenTracking('PhoneEntry');
  const initialPhone = route.params?.phone || '';
  const [phone, setPhone] = useState(initialPhone);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [fbLoading, setFbLoading] = useState(false);
  const { sendPhoneOtp, signInWithGoogle, signInWithFacebook } = useAuth();

  const trimmedPhone = phone.trim();
  // Password field only makes sense to show once a plausible phone has been
  // typed — otherwise it's just an empty field sitting there with nothing
  // to attach to yet.
  const showPassword = trimmedPhone.length > 0;
  const anyLoading = loading || googleLoading || fbLoading;

  // Keyboard-aware collapse — same pattern as LoginScreen: social sign-up
  // + divider fade/shrink out of the way while the phone field is focused,
  // instead of the keyboard shoving them off-screen with a hard jump.
  const socialAnim = useRef(new Animated.Value(1)).current;
  const collapseSocial = () => {
    Animated.timing(socialAnim, { toValue: 0, duration: motion.fast, useNativeDriver: false }).start();
  };
  const expandSocial = () => {
    Animated.timing(socialAnim, { toValue: 1, duration: motion.base, useNativeDriver: false }).start();
  };

  const handleSendOtp = async () => {
    if (!trimmedPhone) {
      Alert.alert(t('common.appName'), t('auth.errors.enterPhone'));
      return;
    }
    if (!PHONE_REGEX.test(trimmedPhone)) {
      Alert.alert(t('common.appName'), t('auth.errors.validPhone'));
      return;
    }
    if (!password || password.length < MIN_PASSWORD_LENGTH) {
      Alert.alert(t('common.appName'), t('auth.errors.passwordTooShort'));
      return;
    }
    setLoading(true);
    try {
      await sendPhoneOtp(trimmedPhone);
      // Password travels with the phone/flow params to PhoneOtpScreen —
      // it's only actually saved to the auth user once the OTP is verified
      // there (supabase.auth.updateUser({ password })), never sent or
      // stored anywhere before that point.
      navigation.navigate('PhoneOtp', { phone: trimmedPhone, password, flow: 'signup' });
    } catch (error) {
      Alert.alert(t('common.error'), getUserFriendlyMessage(error));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignup = async () => {
    setGoogleLoading(true);
    try {
      const result = await signInWithGoogle();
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
      Alert.alert(t('auth.errors.googleLoginError'), getUserFriendlyMessage(error));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleFacebookSignup = async () => {
    setFbLoading(true);
    try {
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
          <Text variant="h3" style={styles.cardTitle}>{t('auth.verifyPhoneTitle')}</Text>

          <Animated.View
            style={{
              opacity: socialAnim,
              maxHeight: socialAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 260] }),
              overflow: 'hidden',
            }}
          >
            {/* ── Google Sign Up ────────────────────────────────────────── */}
            <TouchableOpacity
              style={styles.googleBtn}
              onPress={handleGoogleSignup}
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

            {/* ── Facebook Sign Up ──────────────────────────────────────── */}
            <TouchableOpacity
              style={styles.fbBtn}
              onPress={handleFacebookSignup}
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
          </Animated.View>

          <Text variant="body" color="secondary" style={styles.cardSub}>
            {t('auth.phoneCodeSent')}
          </Text>

          <Text variant="label" style={styles.label}>{t('auth.phoneLabel')}</Text>
          <TextInput
            style={styles.input}
            placeholder={t('auth.phonePlaceholder')}
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            maxLength={11}
            placeholderTextColor={colors.text.muted}
            autoFocus
            onFocus={collapseSocial}
            onBlur={expandSocial}
          />

          {/* Password only appears once a phone number has been typed —
              it's set on the account right after OTP verification
              (PhoneOtpScreen) so this same number + password can be used
              to log back in later without another OTP. */}
          {showPassword && (
            <PasswordField
              label={t('auth.passwordLabel')}
              placeholder="••••••••"
              value={password}
              onChangeText={setPassword}
              helperText={t('auth.passwordHelper')}
              onFocus={collapseSocial}
              onBlur={expandSocial}
            />
          )}

          <Button loading={loading} disabled={anyLoading} onPress={handleSendOtp} style={styles.submitBtn}>
            {t('auth.sendCodeButton')}
          </Button>

          <TouchableOpacity style={styles.linkRow} onPress={() => navigation.navigate('Login')}>
            <Text variant="body" color="secondary">{t('auth.existingAccountPrompt')}</Text>
            <Text variant="bodyStrong" style={{ color: colors.brand.default }}>{t('auth.existingAccountLink')}</Text>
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
  cardSub: { marginBottom: spacing.xl, lineHeight: 20 },
  label: { marginBottom: spacing.xs },
  input: {
    backgroundColor: colors.surface.background, borderRadius: radii.md,
    height: controlHeights.md, paddingHorizontal: spacing.lg,
    fontSize: 15, color: colors.text.primary, marginBottom: spacing.lg,
    borderWidth: 1, borderColor: colors.surface.border,
  },
  submitBtn: { marginTop: spacing.xs, marginBottom: spacing.lg },
  linkRow: { flexDirection: 'row', justifyContent: 'center' },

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
});
