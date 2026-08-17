import React, { useState } from 'react';
import { Card, Text, ListItem, Divider } from './ui';
import LogoutConfirmModal from './LogoutConfirmModal';
import { spacing } from '../theme/tokens';

// Shared "ACCOUNT ACTIONS" section (Log out / Delete account) — used by both
// CustomerProfileScreen and WorkerProfileScreen so the destructive-action
// pattern (and its exact copy/behavior) only lives in one place.
//
// Log Out now confirms first (same two-tap pattern as Delete Account,
// which already goes through DeleteAccountModal via onDeleteAccount) — see
// LogoutConfirmModal.js. onSignOut only fires after the user confirms.
import { useTheme } from "../theme/ThemeContext";
export default function AccountActionsCard({
  onSignOut,
  onDeleteAccount,
  style
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  return <Card variant="dark" style={[styles.card, style]}>
      <Text variant="label" style={styles.label}>ACCOUNT ACTIONS</Text>
      <ListItem icon="log-out" label="Log Out" onPress={() => setShowLogoutConfirm(true)} destructive />
      <Divider inset />
      <ListItem icon="trash-2" label="Delete Account" onPress={onDeleteAccount} destructive />

      <LogoutConfirmModal visible={showLogoutConfirm} onClose={() => setShowLogoutConfirm(false)} onConfirm={onSignOut} />
    </Card>;
}
const createStyles = colors => ({
  card: {
    marginHorizontal: spacing.lg,
    marginTop: 14
  },
  label: {
    color: colors.text.muted,
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginBottom: spacing.xs
  }
});