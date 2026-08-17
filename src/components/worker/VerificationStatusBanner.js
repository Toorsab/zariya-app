import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text, Button, Icon } from '../ui';
import { spacing, radii } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
export default function VerificationStatusBanner({
  status,
  isVerified,
  onReapply
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  if (isVerified) return null;

  // NOTE ON BLOCKING: unverified workers (is_verified=false — true for
  // every status below including 'not_started') already CANNOT receive
  // job offers. progress_booking_offer_batches() hard-filters
  // `is_verified = true` for auto-assign, and WorkerSelectionScreen.js
  // filters the same way for manual selection — so no request ever
  // reaches an unverified worker. This banner is purely a visibility nudge
  // on top of that already-enforced backend rule, not what enforces it.

  if (status === 'not_started') {
    return <View style={[styles.banner, styles.notStarted]}>
        <Icon name="credit-card" size="md" color="default" />
        <View style={{
        flex: 1
      }}>
          <Text variant="label" style={styles.title}>Verify Your CNIC</Text>
          <Text variant="caption" color="secondary" style={styles.body}>
            You won't receive job requests until your CNIC is verified. Get started now — it only takes 5 minutes.
          </Text>
          <Button variant="primary" size="sm" onPress={onReapply} style={{
          marginTop: spacing.md
        }}>
            Start Verification
          </Button>
        </View>
      </View>;
  }
  if (status === 'rejected') {
    return <View style={[styles.banner, styles.rejected]}>
        <Icon name="x-circle" size="md" color="danger" />
        <View style={{
        flex: 1
      }}>
          <Text variant="label" style={styles.title}>Verification Rejected</Text>
          <Text variant="caption" color="secondary" style={styles.body}>
            Your verification was rejected. Please reapply — make sure your CNIC photos are clear.
          </Text>
          <Button variant="danger" size="sm" onPress={onReapply} style={{
          marginTop: spacing.md
        }}>
            Reapply
          </Button>
        </View>
      </View>;
  }
  if (status === 'pending') {
    return <View style={[styles.banner, styles.pending]}>
        <Icon name="clock" size="md" color="default" />
        <View style={{
        flex: 1
      }}>
          <Text variant="label" style={styles.title}>Verification Pending</Text>
          <Text variant="caption" color="secondary" style={styles.body}>
            Admin is reviewing your request. You'll get an update shortly.
          </Text>
        </View>
      </View>;
  }
  return null;
}
const createStyles = colors => StyleSheet.create({
  banner: {
    flexDirection: 'row',
    gap: spacing.md,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.lg,
    borderRadius: radii.lg,
    padding: 14,
    borderLeftWidth: 4
  },
  rejected: {
    backgroundColor: colors.semantic.dangerLight,
    borderLeftColor: colors.semantic.danger
  },
  pending: {
    backgroundColor: colors.semantic.warningLight,
    borderLeftColor: colors.brand.default
  },
  notStarted: {
    backgroundColor: colors.semantic.warningLight,
    borderLeftColor: colors.brand.default
  },
  icon: {
    fontSize: 22
  },
  title: {
    marginBottom: spacing.xs
  },
  body: {
    lineHeight: 18
  }
});