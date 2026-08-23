import React from 'react';
import { View, StyleSheet, Platform } from 'react-native';
import Text from '../ui/Text';
import { spacing } from '../../theme/tokens';

// CONTRAST FIX (Issue #xv — "sign up wizard color contrast sahi nahi").
//
// Root cause: every wizard screen (Name/Age/City/Role/Service/OTP/Complete-
// Profile) rendered a default-variant <Card> on top of a container using
// `colors.surface.dark` (a fixed, always-dark surface by design — see
// theme/palettes.js's header comment). In the LIGHT palette `surface.card`
// (white) contrasted fine against that dark container. In the DARK palette
// `surface.card` is `#1C1C2E` — THE SAME COLOR as `surface.dark` — so the
// card rendered completely invisible against its own background.
//
// NOTE: this is intentionally a standalone component, not a wrapper around
// the shared <Card variant="dark">. Card.js's "dark" variant was changed
// (Issue #ii fix) to resolve through the theme's own `surface.card`/`border`
// tokens, so that its OTHER usages (worker/customer profile cards sitting on
// `surface.background`) properly re-theme with Light/Dark. That's correct
// for those screens, but it means `Card variant="dark"` is no longer a fixed
// "always dark" surface — reusing it here would silently reintroduce this
// exact bug the moment Card.js's theme resolution changes again. This
// component uses fixed hex/rgba values instead, deliberately decoupled from
// both Card.js and the light/dark toggle, so the wizard can't regress even
// if the shared Card component's semantics shift again later.
//
// This also matches common practice: onboarding/auth flows are usually one
// consistent brand moment, independent of a theme setting the user hasn't
// even chosen yet.
//
// Usage:
//   <AuthWizardCard title={t('auth.nameScreenTitle')} subtitle={t('auth.nameScreenSubtitle')}>
//     ...inputs, buttons...
//   </AuthWizardCard>
export default function AuthWizardCard({ title, subtitle, children, style }) {
  return (
    <View style={[styles.card, style]}>
      {title ? <Text variant="h2" style={styles.title}>{title}</Text> : null}
      {subtitle ? <Text variant="body" style={styles.subtitle}>{subtitle}</Text> : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#141422', // fixed — matches theme/palettes.js's surface.darkCard value
    borderWidth: 1,
    borderColor: '#26263A', // fixed — matches surface.darkAlt
    borderRadius: 20,
    padding: spacing.xxl,
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.08, shadowRadius: 10 },
      android: { elevation: 3 },
      default: {},
    }),
  },
  title: {
    color: '#FFFFFF',
    marginBottom: spacing.xs,
  },
  subtitle: {
    color: 'rgba(255,255,255,0.65)',
    marginBottom: spacing.xl,
    lineHeight: 20,
  },
});

// Shared input style for use inside AuthWizardCard — always-dark treatment,
// exported so screens don't have to redeclare `color`/`backgroundColor`
// per-file (that duplication is exactly how the original bug spread to
// every wizard screen identically).
export const authInputStyle = {
  backgroundColor: 'rgba(255,255,255,0.06)',
  borderRadius: 12,
  padding: spacing.lg,
  fontSize: 15,
  color: '#FFFFFF',
  marginBottom: spacing.lg,
  borderWidth: 1,
  borderColor: 'rgba(255,255,255,0.14)',
};

export const authLabelStyle = {
  color: 'rgba(255,255,255,0.55)',
  marginBottom: spacing.xs,
};
