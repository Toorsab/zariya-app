import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text, Button, Icon } from '../ui';
import { colors, spacing, radii } from '../../theme/tokens';

export default function VerificationStatusBanner({ status, isVerified, onReapply }) {
  if (isVerified) return null;

  // NOTE ON BLOCKING: unverified workers (is_verified=false — true for
  // every status below including 'not_started') already CANNOT receive
  // job offers. progress_booking_offer_batches() hard-filters
  // `is_verified = true` for auto-assign, and WorkerSelectionScreen.js
  // filters the same way for manual selection — so no request ever
  // reaches an unverified worker. This banner is purely a visibility nudge
  // on top of that already-enforced backend rule, not what enforces it.

  if (status === 'not_started') {
    return (
      <View style={[styles.banner, styles.notStarted]}>
        <Icon name="credit-card" size="md" color="default" />
        <View style={{ flex: 1 }}>
          <Text variant="label" style={styles.title}>CNIC Verify Karein</Text>
          <Text variant="caption" color="secondary" style={styles.body}>
            Jab tak CNIC verify nahi hoti, aapko koi job request nahi ayegi. Abhi shuru karein — 5 minute lagte hain.
          </Text>
          <Button variant="primary" size="sm" onPress={onReapply} style={{ marginTop: spacing.md }}>
            Verification Shuru Karein
          </Button>
        </View>
      </View>
    );
  }

  if (status === 'rejected') {
    return (
      <View style={[styles.banner, styles.rejected]}>
        <Icon name="x-circle" size="md" color="danger" />
        <View style={{ flex: 1 }}>
          <Text variant="label" style={styles.title}>Verification Reject Ho Gayi</Text>
          <Text variant="caption" color="secondary" style={styles.body}>
            Aapki verification reject kar di gayi hai. Dobara apply karein — CNIC photos clear honi chahiyein.
          </Text>
          <Button variant="danger" size="sm" onPress={onReapply} style={{ marginTop: spacing.md }}>
            Dobara Apply Karein
          </Button>
        </View>
      </View>
    );
  }

  if (status === 'pending') {
    return (
      <View style={[styles.banner, styles.pending]}>
        <Icon name="clock" size="md" color="default" />
        <View style={{ flex: 1 }}>
          <Text variant="label" style={styles.title}>Verification Pending</Text>
          <Text variant="caption" color="secondary" style={styles.body}>
            Admin review kar raha hai. Thori dair mein update milegi.
          </Text>
        </View>
      </View>
    );
  }

  return null;
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row', gap: spacing.md, marginHorizontal: spacing.lg, marginBottom: spacing.lg,
    borderRadius: radii.lg, padding: 14, borderLeftWidth: 4,
  },
  rejected: { backgroundColor: colors.semantic.dangerLight, borderLeftColor: colors.semantic.danger },
  pending: { backgroundColor: colors.semantic.warningLight, borderLeftColor: colors.brand.default },
  notStarted: { backgroundColor: colors.semantic.warningLight, borderLeftColor: colors.brand.default },
  icon: { fontSize: 22 },
  title: { marginBottom: spacing.xs },
  body: { lineHeight: 18 },
});
