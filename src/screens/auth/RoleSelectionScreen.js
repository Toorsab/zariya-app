import React, { useState } from 'react';
import { View, StyleSheet, Alert, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { Text, Card, Button } from '../../components/ui';
import OptionCard from '../../components/auth/OptionCard';
import AuthLogo from '../../components/auth/AuthLogo';
import OfflineBanner from '../../components/OfflineBanner';
import { spacing, radii } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
import { useTranslation } from '../../i18n';
import { useScreenTracking } from '../../hooks/useScreenTracking';
export default function RoleSelectionScreen({
  route,
  navigation
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  const {
    t
  } = useTranslation();
  const {
    reportLoaded
  } = useScreenTracking('RoleSelection');
  const {
    userId,
    phone,
    name: prefillName,
    email,
    provider,
    isNewUser
  } = route.params || {};
  const [role, setRole] = useState(null);
  const [loading, setLoading] = useState(false);
  const handleRoleSelect = selectedRole => {
    setRole(selectedRole);
    setLoading(true);
    // Small delay for visual feedback. No DB write here — the profile row
    // is created once, at the final step of each flow (CnicScreen for
    // worker, CompleteProfileCustomer for customer). Role is carried
    // forward through navigation params from here on for both branches.
    setTimeout(() => {
      // BUG FIX: this used to hardcode `phone: null` here, permanently
      // dropping the already-OTP-verified phone number for every phone
      // signup (this screen sits on that path whenever no role was picked
      // yet). Forward the real value through instead.
      if (selectedRole === 'worker') {
        navigation.navigate('ServiceSelection', {
          userId,
          phone,
          email,
          name: prefillName,
          role: selectedRole,
          isNewUser
        });
      } else {
        // City selection removed from the customer signup wizard — same
        // deferred-city pattern as the worker flow (see AgeScreen.js).
        // Customer's city is now collected post-signup via
        // CustomerCityPrompt on CustomerHomeScreen instead of blocking
        // the wizard. `progress_booking_offer_batches()` already treats
        // a NULL customer.city_id as "skip the city filter" (see
        // 20260802100100_fix_progress_batches_city_filter_leak.sql), so
        // this is consistent with existing backend behavior — not a new
        // tolerance being introduced here.
        navigation.navigate('CompleteProfileCustomer', {
          userId,
          phone,
          email,
          name: prefillName,
          role: selectedRole,
          isNewUser
        });
      }
      setLoading(false);
    }, 150);
  };
  return <KeyboardAvoidingView style={{
    flex: 1
  }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={styles.inner}>
        <AuthLogo size="sm" />

        <Card style={styles.card}>
          <Text variant="h2" style={styles.cardTitle}>{t('auth.completeProfileTitle')}</Text>
          <Text variant="body" color="secondary" style={styles.cardSub}>
            {t('auth.roleQuestion')}
          </Text>

          <View style={styles.optionRow}>
            <OptionCard layout="block" icon="user" label={t('auth.roleCustomer')} desc={t('auth.roleCustomerDesc')} selected={role === 'customer'} onPress={() => handleRoleSelect('customer')} />
            <OptionCard layout="block" icon="tool" label={t('auth.roleWorker')} desc={t('auth.roleWorkerDesc')} selected={role === 'worker'} onPress={() => handleRoleSelect('worker')} />
          </View>

          {role && <Button onPress={() => {}} disabled={loading} loading={loading} style={styles.submitBtn}>
              {t('auth.continueButton')}
            </Button>}
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>;
}
const createStyles = colors => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface.dark
  },
  inner: {
    padding: spacing.xxl,
    paddingBottom: spacing.xxxl + spacing.lg
  },
  card: {
    borderRadius: radii.xl,
    padding: spacing.xxl
  },
  cardTitle: {
    marginBottom: spacing.xs
  },
  cardSub: {
    marginBottom: spacing.xl,
    lineHeight: 20
  },
  optionRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.xl
  },
  submitBtn: {
    marginTop: spacing.sm,
    marginBottom: spacing.lg
  }
});