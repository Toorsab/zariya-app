import React from 'react';
import { View, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { Text, Icon } from '../../ui';
import { spacing, radii } from '../../../theme/tokens';
import { useTheme } from "../../../theme/ThemeContext";
const ROWS_TOP = [{
  icon: 'user',
  label: 'Worker'
}, {
  icon: 'tool',
  label: 'Services'
}, {
  icon: 'zap',
  label: 'Timing'
}, {
  icon: 'map-pin',
  label: 'Address'
}, {
  icon: 'phone',
  label: 'Contact'
}];
export default function ConfirmBookingStep({
  worker,
  combinedName,
  address,
  bg,
  accent,
  totalPrice,
  minJobValue,
  loading,
  onConfirm
}) {
  const {
    colors,
    elevation
  } = useTheme();
  const styles = createStyles(colors, elevation);
  const values = [worker?.name || 'System will find the best worker', combinedName, 'Now — Worker On the Way', address, 'Chat / call after booking'];
  return <View style={styles.stepContent}>
      <Text style={styles.title}>Confirm</Text>
      <Text style={styles.sub}>Everything look good? Confirm the booking</Text>
      <View style={styles.card}>
        {ROWS_TOP.map((r, i) => <React.Fragment key={r.label}>
            <View style={styles.row}>
              <View style={styles.labelRow}>
                <Icon name={r.icon} size="xs" color="secondary" />
                <Text style={styles.label}> {r.label}</Text>
              </View>
              <Text style={styles.value}>{values[i]}</Text>
            </View>
            <View style={styles.divider} />
          </React.Fragment>)}
        <View style={[styles.row, {
        backgroundColor: bg
      }]}>
          <View style={styles.labelRow}>
            <Icon name="credit-card" size="xs" color="secondary" />
            <Text style={[styles.label, styles.totalLabel]}> Total Price</Text>
          </View>
          <Text style={[styles.value, {
          color: accent,
          fontSize: 16
        }]}>Rs. {totalPrice}</Text>
        </View>
      </View>

      {minJobValue > 0 && totalPrice < minJobValue && <View style={styles.warningCard}>
          <Icon name="alert-triangle" size="sm" color={colors.semantic.warningDark} style={{
        marginRight: spacing.sm
      }} />
          <Text style={styles.warningText}>
            The minimum value for this booking is Rs. {minJobValue} — this booking may be blocked.
          </Text>
        </View>}

      <View style={styles.noteCard}>
        <Icon name="info" size="sm" color={colors.semantic.info} style={{
        marginRight: spacing.sm
      }} />
        <Text style={styles.noteText}>
          This price is an estimate. If the job turns out more complex, please discuss it with the worker.
        </Text>
      </View>
      <TouchableOpacity style={[styles.nextBtn, {
      backgroundColor: accent
    }]} onPress={onConfirm} disabled={loading}>
        {loading ? <ActivityIndicator color={colors.text.inverse} /> : <View style={{
        flexDirection: 'row',
        alignItems: 'center'
      }}>
              <Icon name="check-circle" size="sm" color="inverse" />
              <Text style={styles.nextBtnText}> Confirm Booking</Text>
            </View>}
      </TouchableOpacity>
    </View>;
}
const createStyles = (colors, elevation) => StyleSheet.create({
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
  card: {
    backgroundColor: colors.surface.card,
    borderRadius: radii.xl,
    overflow: 'hidden',
    marginBottom: spacing.md + 2,
    ...elevation.flat
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    padding: spacing.md + 2
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1
  },
  label: {
    fontSize: 13,
    color: colors.text.secondary
  },
  totalLabel: {
    fontWeight: '800',
    color: colors.text.primary
  },
  value: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text.primary,
    flex: 2,
    textAlign: 'right'
  },
  divider: {
    height: 1,
    backgroundColor: colors.surface.cardAlt,
    marginHorizontal: spacing.md + 2
  },
  warningCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.semantic.warningLight,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.semantic.warning + '55'
  },
  warningText: {
    flex: 1,
    fontSize: 12,
    color: colors.semantic.warningDark,
    lineHeight: 18
  },
  noteCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.semantic.infoLight,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: colors.semantic.info + '55'
  },
  noteText: {
    flex: 1,
    fontSize: 12,
    color: colors.semantic.info,
    lineHeight: 18
  },
  nextBtn: {
    borderRadius: radii.lg,
    padding: spacing.lg,
    alignItems: 'center',
    marginTop: spacing.sm
  },
  nextBtnText: {
    color: colors.text.inverse,
    fontWeight: '700',
    fontSize: 15
  }
});