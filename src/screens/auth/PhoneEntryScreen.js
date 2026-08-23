import React, { useState, useRef, useEffect } from 'react';
import { View, TouchableOpacity, StyleSheet, Alert, ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, Animated, Linking } from 'react-native';
import { useAuth } from '../../context';
import { getUserFriendlyMessage } from '../../utils/errors';
import { Text, Input, Button } from '../../components/ui';
import AuthLogo from '../../components/auth/AuthLogo';
import GoogleIcon from '../../components/auth/GoogleIcon';
import PasswordField from '../../components/auth/PasswordField';
import OfflineBanner from '../../components/OfflineBanner';
import { spacing, radii, motion } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
import { LEGAL_URL } from '../../config/legal';
import { useTranslation } from '../../i18n';
import { useScreenTracking } from '../../hooks/useScreenTracking';
const PHONE_REGEX = /^03\d{9}$/;
// BUG FIX: was 6 — Supabase's actual password policy requires 8 (see the
// "password should be at least" mapping in utils/errors.ts). A 6-7 char
// password used to pass this check and only get rejected later, after the
// user had already gone through the OTP flow.
const MIN_PASSWORD_LENGTH = 8;
export default function PhoneEntryScreen({
  navigation,
  route
}) {
  const {
    colors,
    elevation
  } = useTheme();
  const styles = createStyles(colors, elevation);
  const {
    t
  } = useTranslation();
  const {
    reportLoaded
  } = useScreenTracking('PhoneEntry');
  const initialPhone = route.params?.phone || '';
  const [phone, setPhone] = useState(initialPhone);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const {
    sendPhoneOtp,
    signInWithGoogle
  } = useAuth();
  const trimmedPhone = phone.trim();
  // Password field only makes sense to show once a plausible phone has been
  // typed — otherwise it's just an empty field sitting there with nothing
  // to attach to yet.
  const showPassword = trimmedPhone.length > 0;
  const anyLoading = loading || googleLoading;

  // The interface adapts to what the user is doing, not the other way
  // around: as soon as they start typing a phone number, "Continue with
  // Google" fades out of the way and the password field settles in below
  // — driven purely by whether the phone field has content, so it also
  // reverses cleanly if they clear it back to empty.
  const socialAnim = useRef(new Animated.Value(1)).current;
  const passwordAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(socialAnim, {
      toValue: showPassword ? 0 : 1,
      duration: showPassword ? motion.fast : motion.base,
      useNativeDriver: false
    }).start();
    Animated.timing(passwordAnim, {
      toValue: showPassword ? 1 : 0,
      duration: motion.base,
      useNativeDriver: true
    }).start();
  }, [showPassword]);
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
      navigation.navigate('PhoneOtp', {
        phone: trimmedPhone,
        password,
        flow: 'signup'
      });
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
          provider: result.provider
        });
      }
    } catch (error) {
      Alert.alert(t('auth.errors.googleLoginError'), getUserFriendlyMessage(error));
    } finally {
      setGoogleLoading(false);
    }
  };
  return <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled">
        <AuthLogo />

        {/* ── Continue with Google + divider — fades out as soon as the
            user starts entering their phone number. ─────────────────── */}
        <Animated.View style={{
        opacity: socialAnim,
        maxHeight: socialAnim.interpolate({
          inputRange: [0, 1],
          outputRange: [0, 160]
        }),
        overflow: 'hidden'
      }}>
          <TouchableOpacity style={styles.googleBtn} onPress={handleGoogleSignup} disabled={anyLoading}>
            {googleLoading ? <ActivityIndicator color="#1C1C2E" size="small" /> : <>
                <GoogleIcon size={20} />
                <Text variant="bodyStrong" style={{ color: '#1C1C2E' }}>{t('auth.googleLogin')}</Text>
              </>}
          </TouchableOpacity>

          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text variant="caption" color="invertedSecondary">{t('auth.orDivider')}</Text>
            <View style={styles.dividerLine} />
          </View>
        </Animated.View>

        <Input variant="dark" placeholder={t('auth.phonePlaceholder')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={11} autoFocus={!!initialPhone} />

        {/* Password only appears once a phone number has been typed —
            it's set on the account right after OTP verification
            (PhoneOtpScreen) so this same number + password can be used
            to log back in later without another OTP. */}
        {showPassword && <Animated.View style={{
        opacity: passwordAnim,
        transform: [{
          translateY: passwordAnim.interpolate({
            inputRange: [0, 1],
            outputRange: [8, 0]
          })
        }]
      }}>
            <PasswordField variant="dark" placeholder={t('auth.passwordPlaceholder')} value={password} onChangeText={setPassword} helperText={t('auth.passwordHelper')} />
          </Animated.View>}

        <Button loading={loading} disabled={anyLoading} onPress={handleSendOtp} style={styles.submitBtn}>
          {t('auth.sendCodeButton')}
        </Button>

        <TouchableOpacity style={styles.linkRow} onPress={() => navigation.navigate('Login')}>
          <Text variant="body" color="invertedSecondary">{t('auth.existingAccountPrompt')}</Text>
          <Text variant="bodyStrong" style={{
          color: colors.brand.default
        }}>{t('auth.existingAccountLink')}</Text>
        </TouchableOpacity>

        {/* ── Terms & privacy reminder — same LEGAL_URL used across the
            app (profile/support screens), so it stays a single source
            of truth once the real website page is live. ────────────── */}
        <Text variant="caption" color="invertedSecondary" style={styles.legalNote}>
          By continuing, you agree to our{' '}
          <Text variant="caption" style={{
          color: colors.brand.default
        }} onPress={() => Linking.openURL(LEGAL_URL)}>
            Terms & Privacy Policy
          </Text>
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>;
}
const createStyles = (colors, elevation) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface.dark
  },
  inner: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.xxl
  },
  submitBtn: {
    marginTop: spacing.sm,
    marginBottom: spacing.xl
  },
  linkRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.xs
  },
  legalNote: {
    textAlign: 'center',
    marginTop: spacing.lg,
    paddingHorizontal: spacing.md
  },
  // Google button
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    justifyContent: 'center',
    // CONTRAST FIX (Issue #xv): colors.surface.card equals colors.surface.dark
    // (this screen's background) in the dark palette — the button was
    // rendering invisible in dark mode. Fixed white regardless of theme,
    // since Google's own brand button is always white/light by convention.
    backgroundColor: '#FFFFFF',
    borderRadius: radii.pill,
    padding: spacing.lg,
    marginBottom: spacing.xl,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2
    },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 2
  },
  // Divider
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.xl
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.14)'
  }
});