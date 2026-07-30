import React, { useState } from 'react';
import {
  View, TextInput, TouchableOpacity,
  StyleSheet, Alert, KeyboardAvoidingView, Platform, ScrollView
} from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { Text, Card, Button } from '../../components/ui';
import AuthLogo from '../../components/auth/AuthLogo';
import OfflineBanner from '../../components/OfflineBanner';
import { colors, spacing, radii } from '../../theme/tokens';

export default function AgeScreen({ route, navigation }) {
  const { userId, phone, email, serviceType, name, city, isNewUser } = route.params || {};
  const [age, setAge] = useState('');
  const [loading, setLoading] = useState(false);
  const { updateProfileStep } = useAuth();

  const handleContinue = async () => {
    const ageNum = parseInt(age.trim(), 10);
    if (!age.trim()) {
      Alert.alert('Zariya', 'Umr likhein');
      return;
    }
    if (isNaN(ageNum) || ageNum < 18 || ageNum > 70) {
      Alert.alert('Zariya', 'Umr 18 se 70 ke darmiyan honi chahiye');
      return;
    }
    setLoading(true);
    try {
      await updateProfileStep(userId, { age: ageNum });
      navigation.navigate('CitySelection', { userId, phone, email, serviceType, name, age: ageNum, isNewUser });
    } catch (e) {
      Alert.alert('Error', e?.message || 'Error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={styles.inner}>
        <AuthLogo size="sm" />

        <Card style={styles.card}>
          <Text variant="h2" style={styles.cardTitle}>Aapki Umr?</Text>
          <Text variant="body" color="secondary" style={styles.cardSub}>
            Eligibility check ke liye zaroori hai
          </Text>

          <Text variant="label" style={styles.label}>Umr (Years)</Text>
          <TextInput
            style={styles.input}
            placeholder="25"
            value={age}
            onChangeText={setAge}
            placeholderTextColor={colors.text.muted}
            keyboardType="numeric"
            maxLength={2}
            autoFocus
          />

          <Button
            onPress={handleContinue}
            disabled={!age.trim() || loading}
            loading={loading}
            style={styles.submitBtn}
          >
            Aage Barhein →
          </Button>

          <TouchableOpacity style={styles.backLink} onPress={() => navigation.goBack()}>
            <Text variant="bodyStrong" style={{ color: colors.brand.default }}>← Wapas</Text>
          </TouchableOpacity>
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface.dark },
  inner: { padding: spacing.xxl, paddingBottom: spacing.xxxl + spacing.lg },
  card: { borderRadius: radii.xl, padding: spacing.xxl },
  cardTitle: { marginBottom: spacing.xs },
  cardSub: { marginBottom: spacing.xl, lineHeight: 20 },
  label: { marginBottom: spacing.xs },
  input: {
    backgroundColor: colors.surface.background, borderRadius: radii.md, padding: spacing.lg,
    fontSize: 15, color: colors.text.primary, marginBottom: spacing.lg,
    borderWidth: 1, borderColor: colors.surface.border, textAlign: 'center',
  },
  submitBtn: { marginBottom: spacing.md },
  backLink: { alignItems: 'center', marginTop: spacing.md },
});