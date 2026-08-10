import React from 'react';
import { Card, ListItem } from '../ui';
import { spacing } from '../../theme/tokens';

// Verification is a trust/identity signal, not a settings item — so it only
// ever gets a permanent slot on Profile in two of its four states:
//   not_started -> nothing here (WorkerHomeScreen's VerificationStatusBanner
//                  already prompts for this; Profile stays clean)
//   pending      -> compact "Verification · Pending review" row
//   rejected     -> compact "Verification · Action required" row
//   verified     -> nothing here (see the ✓ badge next to the name in
//                  ProfileHero instead — that's the permanent representation)
export default function ProfileVerificationRow({ status, isVerified, onPress, style }) {
  if (isVerified) return null;
  if (status !== 'pending' && status !== 'rejected') return null;

  const value = status === 'pending' ? 'Pending review' : 'Action required';

  return (
    <Card variant="dark" style={[styles.card, style]}>
      <ListItem
        dark
        icon="shield"
        label="Verification"
        value={value}
        showChevron
        onPress={onPress}
      />
    </Card>
  );
}

const styles = {
  card: { marginHorizontal: spacing.lg, marginTop: 14, paddingVertical: 2 },
};
