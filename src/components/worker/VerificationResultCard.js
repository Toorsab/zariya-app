import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text, Icon } from '../ui';
import { spacing, radii } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
export default function VerificationResultCard({
  variant,
  onBack
}) {
  const {
    colors,
    elevation
  } = useTheme();
  const styles = createStyles(colors, elevation);
  if (variant === 'pending') {
    return <View style={styles.container}>
        <View style={styles.card}>
          <View style={styles.iconWrap}>
            <Icon name="clock" size="xl" color="inverse" />
          </View>
          <Text style={styles.title}>Request Sent!</Text>
          <Text style={styles.desc}>
            Your verification request has been sent to admin.{'\n'}
            It will be reviewed within 24-48 hours.{'\n\n'}
            You'll be able to accept bookings once verified.
          </Text>
          <View style={styles.statusRow}>
            <Text style={styles.statusLabel}>Status</Text>
            <View style={styles.pendingBadge}>
              <Icon name="clock" size="xs" color="default" />
              <Text style={styles.pendingText}> Under Review</Text>
            </View>
          </View>
          <TouchableOpacity style={styles.backBtn} onPress={onBack}>
            <Icon name="chevron-left" size="sm" color="secondary" />
            <Text style={styles.backBtnText}> Go to Profile</Text>
          </TouchableOpacity>
        </View>
      </View>;
  }

  // variant === 'verified'
  return <View style={styles.container}>
      <View style={styles.card}>
        <View style={[styles.iconWrap, {
        backgroundColor: colors.semantic.success
      }]}>
          <Icon name="check" size="xl" color="inverse" />
        </View>
        <Text style={styles.title}>You Are Verified!</Text>
        <Text style={styles.desc}>Your account has been verified. You can now accept jobs.</Text>
        <TouchableOpacity style={[styles.backBtn, styles.backBtnSuccess]} onPress={onBack}>
          <Icon name="chevron-left" size="sm" color="inverse" />
          <Text style={[styles.backBtnText, styles.backBtnTextSuccess]}> Go Back</Text>
        </TouchableOpacity>
      </View>
    </View>;
}
const createStyles = (colors, elevation) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface.background
  },
  card: {
    margin: spacing.xxl,
    marginTop: 80,
    backgroundColor: colors.surface.card,
    borderRadius: radii.xl + 4,
    padding: spacing.xxl + 4,
    alignItems: 'center',
    ...elevation.raised
  },
  iconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.brand.default,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.text.primary,
    marginBottom: spacing.md
  },
  desc: {
    fontSize: 14,
    color: colors.text.secondary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: spacing.xl
  },
  statusRow: {
    backgroundColor: colors.surface.background,
    borderRadius: radii.lg,
    padding: spacing.lg,
    width: '100%',
    marginBottom: spacing.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  statusLabel: {
    fontSize: 13,
    color: colors.text.secondary,
    fontWeight: '600'
  },
  pendingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.brand.light,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 5
  },
  pendingText: {
    color: colors.brand.dark,
    fontSize: 12,
    fontWeight: '700'
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface.background,
    borderRadius: radii.lg,
    padding: spacing.lg,
    width: '100%',
    borderWidth: 1,
    borderColor: colors.surface.border
  },
  backBtnSuccess: {
    backgroundColor: colors.semantic.success,
    borderColor: colors.semantic.success
  },
  backBtnText: {
    color: colors.text.secondary,
    fontWeight: '700',
    fontSize: 14
  },
  backBtnTextSuccess: {
    color: colors.text.inverse
  }
});