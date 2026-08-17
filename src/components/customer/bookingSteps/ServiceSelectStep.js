import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text, Icon } from '../../ui';
import SubServiceList from '../SubServiceList';
import { spacing, radii } from '../../../theme/tokens';
import { useTheme } from "../../../theme/ThemeContext";
export default function ServiceSelectStep({
  loadingServices,
  loadError,
  subServices,
  cartItems,
  totalPrice,
  accent,
  bg,
  onQtyChange,
  onNext,
  onRetry
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  const itemCount = cartItems.reduce((sum, item) => sum + item.qty, 0);
  return <View style={styles.stepContent}>
      <Text style={styles.title}>What's the Job?</Text>
      <Text style={styles.sub}>Select one or more jobs — you'll know the price upfront</Text>

      <SubServiceList subServices={subServices} loading={loadingServices} error={loadError} cartItems={cartItems} accentColor={accent} tintColor={bg} onQtyChange={onQtyChange} onRetry={onRetry} />

      {itemCount > 0 && <View style={styles.runningTotal}>
          <Text style={styles.runningTotalLabel}>{itemCount} job{itemCount > 1 ? 's' : ''} selected</Text>
          <Text style={[styles.runningTotalPrice, {
        color: accent
      }]}>Rs. {totalPrice}</Text>
        </View>}

      <TouchableOpacity style={[styles.nextBtn, {
      backgroundColor: accent
    }, itemCount === 0 && styles.btnDisabled]} onPress={onNext} disabled={itemCount === 0}>
        <Text style={styles.nextBtnText}>Continue</Text>
        <Icon name="arrow-right" size="sm" color="inverse" />
      </TouchableOpacity>
    </View>;
}
const createStyles = colors => StyleSheet.create({
  stepContent: {
    paddingBottom: 40
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.text.primary,
    marginBottom: spacing.sm - 2
  },
  sub: {
    fontSize: 13,
    color: colors.text.secondary,
    marginBottom: spacing.xl
  },
  runningTotal: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.surface.card,
    borderRadius: radii.md,
    padding: spacing.md + 2,
    marginTop: spacing.xs + 2,
    marginBottom: spacing.xs + 2,
    borderWidth: 1,
    borderColor: colors.surface.border
  },
  runningTotalLabel: {
    fontSize: 12,
    color: colors.text.secondary,
    fontWeight: '600'
  },
  runningTotalPrice: {
    fontSize: 16,
    fontWeight: '800'
  },
  nextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: radii.lg,
    padding: spacing.lg,
    marginTop: spacing.sm
  },
  nextBtnText: {
    color: colors.text.inverse,
    fontWeight: '700',
    fontSize: 15
  },
  btnDisabled: {
    opacity: 0.4
  }
});
