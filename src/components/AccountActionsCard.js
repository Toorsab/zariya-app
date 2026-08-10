import React from 'react';
import { Card, Text, ListItem, Divider } from './ui';
import { colors, spacing } from '../theme/tokens';

// Shared "ACCOUNT ACTIONS" section (Log out / Delete account) — used by both
// CustomerProfileScreen and WorkerProfileScreen so the destructive-action
// pattern (and its exact copy/behavior) only lives in one place.
export default function AccountActionsCard({ onSignOut, onDeleteAccount, style }) {
  return (
    <Card variant="dark" style={[styles.card, style]}>
      <Text variant="label" style={styles.label}>ACCOUNT ACTIONS</Text>
      <ListItem icon="log-out" label="Logout Karein" onPress={onSignOut} destructive />
      <Divider inset />
      <ListItem icon="trash-2" label="Account Delete Karein" onPress={onDeleteAccount} destructive />
    </Card>
  );
}

const styles = {
  card: { marginHorizontal: spacing.lg, marginTop: 14 },
  label: { color: colors.text.muted, letterSpacing: 1, textTransform: 'uppercase', marginBottom: spacing.xs },
};
