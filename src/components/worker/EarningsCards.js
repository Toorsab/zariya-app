import React from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { Text, Icon } from '../ui';
import { spacing, radii } from '../../theme/tokens';

// Usage: <EarningsCards loading={earningsLoading} earnings={{ today, week, month }} />
import { useTheme } from "../../theme/ThemeContext";
export default function EarningsCards({
  loading,
  earnings
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  return <View style={styles.section}>
      <View style={styles.titleRow}>
        <Icon name="trending-up" size="xs" color="muted" />
        <Text variant="caption" style={styles.title}> Your Earnings</Text>
      </View>
      {loading ? <View style={styles.row}>
          {[0, 1, 2].map(i => <View key={i} style={styles.card}>
              <ActivityIndicator color={colors.brand.default} size="small" />
            </View>)}
        </View> : <View style={styles.row}>
          <View style={styles.card}>
            <Text variant="caption" style={styles.cardLabel}>Today</Text>
            <Text style={styles.cardAmount}>Rs. {earnings.today.toLocaleString()}</Text>
          </View>
          <View style={[styles.card, styles.cardHighlight]}>
            <Text variant="caption" style={[styles.cardLabel, {
          color: colors.text.inverse
        }]}>This Week</Text>
            <Text style={[styles.cardAmount, {
          color: colors.text.inverse
        }]}>Rs. {earnings.week.toLocaleString()}</Text>
          </View>
          <View style={styles.card}>
            <Text variant="caption" style={styles.cardLabel}>This Month</Text>
            <Text style={styles.cardAmount}>Rs. {earnings.month.toLocaleString()}</Text>
          </View>
        </View>}
    </View>;
}
// THEME FIX (#Issueii): section/cards were pinned to the always-dark
// surface.dark token plus literal white-on-black rgba() overlays — now
// follow the active theme like WorkerHeader right above it.
const createStyles = colors => StyleSheet.create({
  section: {
    backgroundColor: colors.surface.card,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.lg,
    borderBottomLeftRadius: radii.xl,
    borderBottomRightRadius: radii.xl
  },
  title: {
    color: colors.text.muted,
    fontWeight: '700',
    letterSpacing: 0.5
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
    marginLeft: 2
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm
  },
  card: {
    flex: 1,
    backgroundColor: colors.surface.cardAlt,
    borderRadius: radii.lg,
    padding: spacing.md,
    alignItems: 'center',
    minHeight: 58,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.surface.border
  },
  cardHighlight: {
    backgroundColor: colors.brand.default,
    borderColor: colors.brand.default
  },
  cardLabel: {
    color: colors.text.secondary,
    fontWeight: '700',
    marginBottom: spacing.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.4
  },
  cardAmount: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.text.primary
  }
});