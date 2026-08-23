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

// Same "03XXXXXXXXX" phone validation used everywhere else in the app
// (PhoneEntryScreen, VerificationScreen). Login is phone-only now — no
// email identifier — same as signup.
const PHONE_REGEX = /^03\d{9}$/;
export default function LoginScreen({
  navigation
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
  } = useScreenTracking('Login');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const {
    signInWithPhone,
    signInWithGoogle
  } = useAuth();
  const trimmed = phone.trim();
  const showPassword = trimmed.length > 0;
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
  const handleSubmit = async () => {
    if (!trimmed) {
      Alert.alert(t('common.appName'), t('auth.errors.enterPhone'));
      return;
    }
    if (!PHONE_REGEX.test(trimmed)) {
      Alert.alert(t('common.appName'), t('auth.errors.validPhone'));
      return;
    }
    if (!password) {
      Alert.alert(t('common.appName'), t('auth.errors.enterPassword'));
      return;
    }
    setLoading(true);
    try {
      await signInWithPhone(trimmed, password);
    } catch (error) {
      Alert.alert(t('auth.errors.loginFailed'), getUserFriendlyMessage(error));
    } finally {
      setLoading(false);
    }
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
          provider: result.provider
        });
      }
      // Agar needsProfile false hai to RootNavigation automatically sahi stack show karega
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
            user starts entering their phone number, so the interface
            reads as adapting to their task rather than an animation
            playing on top of it. ──────────────────────────────────── */}
        <Animated.View style={{
        opacity: socialAnim,
        maxHeight: socialAnim.interpolate({
          inputRange: [0, 1],
          outputRange: [0, 160]
        }),
        overflow: 'hidden'
      }}>
          <TouchableOpacity style={styles.googleBtn} onPress={handleGoogleLogin} disabled={anyLoading}>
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

        {/* ── Phone Input ──────────────────────────────────────────────── */}
        <Input variant="dark" placeholder={t('auth.phonePlaceholder')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={11} />

        {/* ── Password — hidden until the phone number entry begins ──── */}
        {showPassword && <Animated.View style={{
        opacity: passwordAnim,
        transform: [{
          translateY: passwordAnim.interpolate({
            inputRange: [0, 1],
            outputRange: [8, 0]
          })
        }]
      }}>
            <PasswordField variant="dark" placeholder={t('auth.passwordPlaceholder')} value={password} onChangeText={setPassword} />
          </Animated.View>}

        <Button loading={loading} disabled={anyLoading} onPress={handleSubmit} style={styles.submitBtn}>
          {t('auth.loginButton')}
        </Button>

        <TouchableOpacity style={styles.linkRow} onPress={() => navigation.navigate('PhoneEntry')}>
          <Text variant="body" color="invertedSecondary">{t('auth.newAccountPrompt')}</Text>
          <Text variant="bodyStrong" style={{
          color: colors.brand.default
        }}>{t('auth.newAccountLink')}</Text>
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
  // Google button
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    justifyContent: 'center',
    // CONTRAST FIX (Issue #xv): see PhoneEntryScreen.js — same bug, same fix.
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
  }
});