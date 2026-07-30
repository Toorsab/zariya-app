import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text, Button } from '../ui';
import { colors, spacing, radii } from '../../theme/tokens';

export default function VerificationStatusBanner({ status, isVerified, onReapply }) {
  if (isVerified) return null;

  if (status === 'rejected') {
    return (
      <View style={[styles.banner, styles.rejected]}>
        <Text style={styles.icon}>❌</Text>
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
        <Text style={styles.icon}>⏳</Text>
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
  icon: { fontSize: 22 },
  title: { marginBottom: spacing.xs },
  body: { lineHeight: 18 },
});
