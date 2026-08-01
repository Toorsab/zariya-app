import React, { useState } from 'react';
import {
  View, StyleSheet, Alert,
  KeyboardAvoidingView, Platform, ScrollView
} from 'react-native';
import { useAuth } from '../../context';
import { Text, Card, Button, OptionCard } from '../../components/ui';
import AuthLogo from '../../components/auth/AuthLogo';
import OfflineBanner from '../../components/OfflineBanner';
import { colors, spacing, radii } from '../../theme/tokens';
import { useTranslation } from '../../i18n';
import { useScreenTracking } from '../../hooks/useScreenTracking';

export default function RoleSelectionScreen({ route, navigation }) {
  const { t } = useTranslation();
  const { reportLoaded } = useScreenTracking('RoleSelection');
  const { userId, name: prefillName, email, provider, isNewUser } = route.params || {};
  const [role, setRole] = useState(null);
  const [loading, setLoading] = useState(false);
  const { createProfileStep } = useAuth();

  const handleRoleSelect = async (selectedRole) => {
    setRole(selectedRole);
    setLoading(true);
    try {
      await createProfileStep(userId, { role: selectedRole });
      // Small delay for visual feedback
      setTimeout(() => {
        if (selectedRole === 'worker') {
          navigation.navigate('ServiceSelection', { userId, phone: null, email, name: prefillName, isNewUser });
        } else {
          navigation.navigate('CitySelection', { userId, phone: null, email, name: prefillName, role: 'customer', isNewUser });
        }
        setLoading(false);
      }, 150);
    } catch (e) {
      setLoading(false);
      Alert.alert(t('common.error'), e?.message || t('common.error'));
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={styles.inner}>
        <AuthLogo size="sm" />

        <Card style={styles.card}>
          <Text variant="h2" style={styles.cardTitle}>{t('auth.completeProfileTitle')}</Text>
          <Text variant="body" color="secondary" style={styles.cardSub}>
            {t('auth.roleQuestion')}
          </Text>

          <View style={styles.optionRow}>
            <OptionCard
              layout="block"
              icon="👤"
              label={t('auth.roleCustomer')}
              desc={t('auth.roleCustomerDesc')}
              selected={role === 'customer'}
              onPress={() => handleRoleSelect('customer')}
            />
            <OptionCard
              layout="block"
              icon="🔨"
              label={t('auth.roleWorker')}
              desc={t('auth.roleWorkerDesc')}
              selected={role === 'worker'}
              onPress={() => handleRoleSelect('worker')}
            />
          </View>

          {role && (
            <Button
              onPress={() => {}}
              disabled={loading}
              loading={loading}
              style={styles.submitBtn}
            >
              {t('auth.continueButton')}
            </Button>
          )}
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
  optionRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.xl },
  submitBtn: { marginTop: spacing.sm, marginBottom: spacing.lg },
});