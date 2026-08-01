import React, { useState } from 'react';
import {
  View, TextInput, TouchableOpacity,
  StyleSheet, Alert, KeyboardAvoidingView, Platform, ScrollView
} from 'react-native';
import { useAuth } from '../../context';
import { Text, Card, Button } from '../../components/ui';
import AuthLogo from '../../components/auth/AuthLogo';
import OfflineBanner from '../../components/OfflineBanner';
import { colors, spacing, radii } from '../../theme/tokens';
import { useTranslation } from '../../i18n';
import { useScreenTracking } from '../../hooks/useScreenTracking';

export default function AgeScreen({ route, navigation }) {
  const { t } = useTranslation();
  const { reportLoaded } = useScreenTracking('Age');
  const { userId, phone, email, serviceType, name, city, isNewUser } = route.params || {};
  const [age, setAge] = useState('');
  const [loading, setLoading] = useState(false);
  const { updateProfileStep } = useAuth();

  const handleContinue = async () => {
    const ageNum = parseInt(age.trim(), 10);
    if (!age.trim()) {
      Alert.alert(t('common.appName'), t('auth.errors.enterAge'));
      return;
    }
    if (isNaN(ageNum) || ageNum < 18 || ageNum > 70) {
      Alert.alert(t('common.appName'), t('auth.errors.validAge'));
      return;
    }
    setLoading(true);
    try {
      await updateProfileStep(userId, { age: ageNum });
      navigation.navigate('CitySelection', { userId, phone, email, serviceType, name, age: ageNum, isNewUser });
    } catch (e) {
      Alert.alert(t('common.error'), e?.message || t('common.error'));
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
          <Text variant="h2" style={styles.cardTitle}>{t('auth.ageScreenTitle')}</Text>
          <Text variant="body" color="secondary" style={styles.cardSub}>
            {t('auth.ageScreenSubtitle')}
          </Text>

          <Text variant="label" style={styles.label}>{t('auth.ageLabel')}</Text>
          <TextInput
            style={styles.input}
            placeholder={t('auth.agePlaceholder')}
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
            {t('auth.continueButton')}
          </Button>

          <TouchableOpacity style={styles.backLink} onPress={() => navigation.goBack()}>
            <Text variant="bodyStrong" style={{ color: colors.brand.default }}>{t('auth.backButton')}</Text>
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