import React from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { spacing } from '../../theme/tokens';
import { useTranslation } from '../../i18n';
import { useBranding } from '../../context/BrandingProvider';

// Usage: <AuthLogo />                       — large, stacked (LoginScreen hero)
//        <AuthLogo size="sm" />             — small, inline row (Register/VerifyOtp/CompleteProfile)
//        <AuthLogo tagline="..." />         — optional tagline under the wordmark
//
// Renders the actual Warkin wordmark instead of a hand-rolled emoji+text
// lockup, so every auth screen shows the real brand asset. Uses plain RN
// Text (not the ui/Text wrapper) for the tagline so it inherits size/weight
// from its own style instead of resetting to the wrapper's own typography
// variant.
//
// BRANDING (admin panel → "Branding" tab): if admin has uploaded a logo,
// it's used here live (no rebuild) in place of the bundled wordmark.
export default function AuthLogo({ size = 'lg', tagline }) {
  const { t } = useTranslation();
  const { logoUrl } = useBranding();
  const source = logoUrl ? { uri: logoUrl } : require('../../../assets/warkin-wordmark.png');
  if (size === 'sm') {
    return (
      <View style={styles.rowWrap}>
        <Image
          source={source}
          style={styles.wordmarkSm}
          resizeMode="contain"
        />
      </View>
    );
  }

  return (
    <View style={styles.columnWrap}>
      <Image
        source={source}
        style={styles.wordmarkLg}
        resizeMode="contain"
      />
      <Text style={styles.urdu}>{t('auth.welcomeTagline')}</Text>
      {tagline ? <Text style={styles.tagline}>{tagline}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Large — stacked, used once at the top of LoginScreen
  columnWrap: { alignItems: 'center', marginBottom: spacing.xxxl },
  wordmarkLg: { width: 230, height: 107 },
  urdu: { fontSize: 16, color: 'rgba(255,255,255,0.4)', marginTop: 2 },
  tagline: { fontSize: 13, color: 'rgba(255,255,255,0.35)', marginTop: spacing.xs },

  // Small — inline row, used at the top of Register/VerifyOtp/CompleteProfile
  rowWrap: {
    alignItems: 'center', marginTop: spacing.xl, marginBottom: spacing.xxl,
    flexDirection: 'row', justifyContent: 'center', gap: spacing.md,
  },
  wordmarkSm: { width: 150, height: 70 },
});
