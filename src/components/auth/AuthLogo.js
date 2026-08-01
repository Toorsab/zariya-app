import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors, spacing, radii } from '../../theme/tokens';
import { useTranslation } from '../../i18n';

// Usage: <AuthLogo />                       — large, stacked (LoginScreen hero)
//        <AuthLogo size="sm" />             — small, inline row (Register/VerifyOtp/CompleteProfile)
//        <AuthLogo tagline="..." />         — optional tagline under the wordmark
//
// Every auth screen previously hand-rolled the same "⚡ Zariya" lockup with
// its own logoWrap/logoIcon/logoText/logoAccent styles and raw hex values
// (#F5A623, #1C1C2E, #fff...). This centralizes it on the shared tokens.
// Uses plain RN Text (not the ui/Text wrapper) so the "ya" accent span
// correctly inherits size/weight from its parent instead of resetting to
// the wrapper's own typography variant.
export default function AuthLogo({ size = 'lg', tagline }) {
  const { t } = useTranslation();
  if (size === 'sm') {
    return (
      <View style={styles.rowWrap}>
        <View style={styles.iconSm}>
          <Text style={styles.emojiSm}>⚡</Text>
        </View>
        <Text style={styles.textSm}>
          Zari<Text style={styles.accent}>ya</Text>
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.columnWrap}>
      <View style={styles.iconLg}>
        <Text style={styles.emojiLg}>⚡</Text>
      </View>
      <Text style={styles.textLg}>
        Zari<Text style={styles.accent}>ya</Text>
      </Text>
      <Text style={styles.urdu}>{t('auth.welcomeTagline')}</Text>
      {tagline ? <Text style={styles.tagline}>{tagline}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Large — stacked, used once at the top of LoginScreen
  columnWrap: { alignItems: 'center', marginBottom: spacing.xxxl },
  iconLg: {
    width: 80, height: 80, backgroundColor: colors.brand.default,
    borderRadius: radii.xl, alignItems: 'center', justifyContent: 'center',
    marginBottom: spacing.md,
  },
  emojiLg: { fontSize: 38 },
  textLg: { fontSize: 38, fontWeight: '800', color: colors.text.inverse, letterSpacing: -1 },
  urdu: { fontSize: 16, color: 'rgba(255,255,255,0.4)', marginTop: 2 },
  tagline: { fontSize: 13, color: 'rgba(255,255,255,0.35)', marginTop: spacing.xs },

  // Small — inline row, used at the top of Register/VerifyOtp/CompleteProfile
  rowWrap: {
    alignItems: 'center', marginTop: spacing.xl, marginBottom: spacing.xxl,
    flexDirection: 'row', justifyContent: 'center', gap: spacing.md,
  },
  iconSm: {
    width: 44, height: 44, backgroundColor: colors.brand.default,
    borderRadius: radii.lg, alignItems: 'center', justifyContent: 'center',
  },
  emojiSm: { fontSize: 22 },
  textSm: { fontSize: 28, fontWeight: '800', color: colors.text.inverse },

  accent: { color: colors.brand.default },
});
