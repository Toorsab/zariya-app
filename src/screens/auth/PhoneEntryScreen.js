import React, { useState } from 'react';
import {
  View, TextInput, TouchableOpacity,
  StyleSheet, Alert, KeyboardAvoidingView, Platform, ScrollView
} from 'react-native';
import { useAuth } from '../../context';
import { getUserFriendlyMessage } from '../../utils/errors';
import { Text, Card, Button } from '../../components/ui';
import AuthLogo from '../../components/auth/AuthLogo';
import OfflineBanner from '../../components/OfflineBanner';
import { colors, spacing, radii } from '../../theme/tokens';
import { useTranslation } from '../../i18n';
import { useScreenTracking } from '../../hooks/useScreenTracking';

const PHONE_REGEX = /^03\d{9}$/;

export default function PhoneEntryScreen({ navigation, route }) {
  const { t } = useTranslation();
  const { reportLoaded } = useScreenTracking('PhoneEntry');
  const initialPhone = route.params?.phone || '';
  const [phone, setPhone] = useState(initialPhone);
  const [loading, setLoading] = useState(false);
  const { sendPhoneOtp } = useAuth();

  const handleSendOtp = async () => {
    const trimmed = phone.trim();
    if (!trimmed) {
      Alert.alert(t('common.appName'), t('auth.errors.enterPhone'));
      return;
    }
    if (!PHONE_REGEX.test(trimmed)) {
      Alert.alert(t('common.appName'), t('auth.errors.validPhone'));
      return;
    }
    setLoading(true);
    try {
      await sendPhoneOtp(trimmed);
      navigation.navigate('PhoneOtp', { phone: trimmed, flow: 'signup' });
    } catch (error) {
      Alert.alert(t('common.error'), getUserFriendlyMessage(error));
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled">
        <AuthLogo />

        <Card style={styles.card}>
          <Text variant="h3" style={styles.cardTitle}>{t('auth.verifyPhoneTitle')}</Text>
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
          />

          <Button loading={loading} disabled={loading} onPress={handleSendOtp} style={styles.submitBtn}>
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
    backgroundColor: colors.surface.background, borderRadius: radii.md, padding: spacing.lg,
    fontSize: 15, color: colors.text.primary, marginBottom: spacing.lg,
    borderWidth: 1, borderColor: colors.surface.border,
  },
  submitBtn: { marginTop: spacing.xs, marginBottom: spacing.lg },
  linkRow: { flexDirection: 'row', justifyContent: 'center' },
});