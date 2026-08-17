import React, { useState } from 'react';
import { View, TextInput, TouchableOpacity, StyleSheet, Alert, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { useAuth } from '../../context';
import { getUserFriendlyMessage } from '../../utils/errors';
import { Text, Card, Button, Icon } from '../../components/ui';
import AuthLogo from '../../components/auth/AuthLogo';
import OfflineBanner from '../../components/OfflineBanner';
import { spacing, radii } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
import { useTranslation } from '../../i18n';
import { useScreenTracking } from '../../hooks/useScreenTracking';

// City selection removed from this screen — same deferred-city pattern as
// the worker signup wizard (see AgeScreen.js). City is now collected
// post-signup via CustomerCityPrompt on CustomerHomeScreen instead of
// blocking the wizard. `city` is intentionally omitted from
// createProfileStep(); ProfileProvider.tsx already handles a missing city
// as `null`, and the auto-assign matching path already treats a NULL
// customer.city_id as "skip the city filter" (see
// 20260802100100_fix_progress_batches_city_filter_leak.sql).
export default function CompleteProfileCustomer({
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
  } = useScreenTracking('CompleteProfileCustomer');
  const {
    userId,
    phone,
    email,
    name,
    isNewUser
  } = route.params || {};
  const [nameInput, setNameInput] = useState(name || '');
  const [loading, setLoading] = useState(false);
  const {
    createProfileStep
  } = useAuth();
  const handleComplete = async () => {
    const trimmedName = nameInput.trim();
    if (!trimmedName) {
      Alert.alert(t('common.appName'), t('auth.errors.enterName'));
      return;
    }
    if (trimmedName.length < 2) {
      Alert.alert(t('common.appName'), t('auth.errors.validName'));
      return;
    }
    setLoading(true);
    try {
      await createProfileStep(userId, {
        name: trimmedName,
        phone,
        email,
        role: 'customer'
      });
      // RootNavigation handles the rest
    } catch (e) {
      Alert.alert(t('common.error'), getUserFriendlyMessage(e));
    } finally {
      setLoading(false);
    }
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
            {t('auth.completeProfileSubtitle')}
          </Text>

          <Text variant="label" style={styles.label}>{t('auth.nameLabel')}</Text>
          <View style={styles.inputWrapper}>
            <Icon name="user" size="sm" color="muted" style={styles.inputPrefix} />
            <TextInput style={styles.input} value={nameInput} onChangeText={setNameInput} placeholder={t('auth.namePlaceholder')} placeholderTextColor={colors.text.muted} autoCapitalize="words" />
          </View>

          <View style={styles.privacyNote}>
            <Icon name="lock" size="sm" color={colors.semantic.successDark} style={styles.privacyIcon} />
            <Text variant="caption" style={{
            flex: 1,
            color: colors.semantic.successDark,
            lineHeight: 18
          }}>
              {t('auth.privacyNote')}
            </Text>
          </View>

          <Button onPress={handleComplete} disabled={!nameInput.trim() || loading} loading={loading} style={styles.submitBtn}>
            {t('auth.completeCustomerButton')}
          </Button>

          <TouchableOpacity style={styles.backLink} onPress={() => navigation.goBack()}>
            <Text variant="bodyStrong" style={{
            color: colors.brand.default
          }}>{t('auth.backButton')}</Text>
          </TouchableOpacity>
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
  label: {
    marginBottom: spacing.xs
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface.background,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.surface.border,
    marginBottom: spacing.lg
  },
  inputPrefix: {
    paddingHorizontal: spacing.md,
    color: colors.text.muted
  },
  input: {
    flex: 1,
    padding: spacing.lg,
    fontSize: 15,
    color: colors.text.primary,
    backgroundColor: 'transparent'
  },
  privacyNote: {
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: colors.semantic.successLight,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.xl,
    borderWidth: 1,
    borderColor: colors.semantic.success + '55'
  },
  privacyIcon: {
    fontSize: 16
  },
  submitBtn: {
    marginBottom: spacing.md
  },
  backLink: {
    alignItems: 'center',
    marginTop: spacing.md
  }
});