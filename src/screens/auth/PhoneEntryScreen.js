import React, { useState } from 'react';
import {
  View, TextInput, TouchableOpacity,
  StyleSheet, Alert, KeyboardAvoidingView, Platform, ScrollView
} from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { getUserFriendlyMessage } from '../../utils/errors';
import { Text, Card, Button } from '../../components/ui';
import AuthLogo from '../../components/auth/AuthLogo';
import OfflineBanner from '../../components/OfflineBanner';
import { colors, spacing, radii } from '../../theme/tokens';

const PHONE_REGEX = /^03\d{9}$/;

export default function PhoneEntryScreen({ navigation, route }) {
  const initialPhone = route.params?.phone || '';
  const [phone, setPhone] = useState(initialPhone);
  const [loading, setLoading] = useState(false);
  const { sendPhoneOtp } = useAuth();

  const handleSendOtp = async () => {
    const trimmed = phone.trim();
    if (!trimmed) {
      Alert.alert('Zariya', 'Phone number likhein');
      return;
    }
    if (!PHONE_REGEX.test(trimmed)) {
      Alert.alert('Zariya', 'Phone number 03 se shuru aur 11 digits ka hona chahiye');
      return;
    }
    setLoading(true);
    try {
      await sendPhoneOtp(trimmed);
      navigation.navigate('PhoneOtp', { phone: trimmed, flow: 'signup' });
    } catch (error) {
      Alert.alert('Error', getUserFriendlyMessage(error));
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled">
        <AuthLogo tagline="Kaam dhundna ab aasaan hai" />

        <Card style={styles.card}>
          <Text variant="h3" style={styles.cardTitle}>Phone Number Verify Karein</Text>
          <Text variant="body" color="secondary" style={styles.cardSub}>
            Hum aapke number par 6-digit code bhejeinge
          </Text>

          <Text variant="label" style={styles.label}>Phone Number</Text>
          <TextInput
            style={styles.input}
            placeholder="03XX-XXXXXXX"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            maxLength={11}
            placeholderTextColor={colors.text.muted}
            autoFocus
          />

          <Button loading={loading} disabled={loading} onPress={handleSendOtp} style={styles.submitBtn}>
            Code Bhejein →
          </Button>

          <TouchableOpacity style={styles.linkRow} onPress={() => navigation.navigate('Login')}>
            <Text variant="body" color="secondary">Pehle se account hai? </Text>
            <Text variant="bodyStrong" style={{ color: colors.brand.default }}>Login Karein</Text>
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