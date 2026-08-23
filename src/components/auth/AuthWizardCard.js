import React from 'react';
import { StyleSheet } from 'react-native';
import Card from '../ui/Card';
import Text from '../ui/Text';
import { spacing } from '../../theme/tokens';

// CONTRAST FIX (Issue #xv — "sign up wizard color contrast sahi nahi").
//
// Root cause: every wizard screen (Name/Age/City/Role/Service/OTP/Complete-
// Profile) rendered a default-variant <Card> — which paints itself with
// `colors.surface.card` — on top of a container using `colors.surface.dark`.
// In the LIGHT palette those two are different (#FFFFFF vs #1C1C2E), so it
// looked fine. In the DARK palette `surface.card` and `surface.dark` are
// THE SAME COLOR (#1C1C2E) — the card was rendering completely invisible
// against its own background, and any text using `colors.text.primary`
// (dark navy in light mode) landed on a dark card with no contrast either.
//
// Fix: the entire signup/login wizard now deliberately uses ONE fixed dark
// treatment regardless of the user's light/dark theme preference — the same
// pattern already used correctly on WorkerProfileScreen/CustomerProfileScreen
// (variant="dark" card + text.inverse). This is also the more common
// real-world pattern: onboarding/auth flows are usually their own consistent
// brand moment, decoupled from a setting the user hasn't even chosen yet.
//
// Usage:
//   <AuthWizardCard title={t('auth.nameScreenTitle')} subtitle={t('auth.nameScreenSubtitle')}>
//     ...inputs, buttons...
//   </AuthWizardCard>
export default function AuthWizardCard({ title, subtitle, children, style }) {
  return (
    <Card variant="dark" style={[styles.card, style]}>
      {title ? <Text variant="h2" style={styles.title}>{title}</Text> : null}
      {subtitle ? <Text variant="body" style={styles.subtitle}>{subtitle}</Text> : null}
      {children}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    padding: spacing.xxl,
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
