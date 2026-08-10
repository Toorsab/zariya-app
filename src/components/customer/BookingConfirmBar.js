import React from 'react';
import { View, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { Text, Icon } from '../ui';
import { colors, spacing, radii } from '../../theme/tokens';

export default function BookingConfirmBar({
  count,
  totalPrice,
  accentColor,
  autoAssign,
  confirming,
  disabled,
  onConfirm,
}) {
  // Single button — behavior driven entirely by the customer's auto-assign
  // preference. autoAssign=true -> jump to address (server auto-assigns a
  // worker). autoAssign=false -> go to the worker list to pick manually.
  return (
    <View style={styles.wrap}>
      <View style={styles.summary}>
        <Text variant="caption" color="secondary">{count} kaam select kiye</Text>
        <Text variant="bodyStrong" style={{ color: accentColor }}>Total: Rs. {totalPrice}</Text>
      </View>

      <TouchableOpacity
        style={[styles.instantBtn, { backgroundColor: accentColor }, disabled && styles.disabled]}
        onPress={onConfirm}
        disabled={disabled}
      >
        {confirming ? (
          <ActivityIndicator color={colors.text.inverse} size="small" />
        ) : autoAssign ? (
          <View style={styles.btnInner}>
            <Icon name="zap" size="lg" color="inverse" />
            <View>
              <Text style={{ color: colors.text.inverse, fontWeight: '800', fontSize: 14 }}>Abhi Chahiye</Text>
              <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 11 }}>Nearest worker auto-assign</Text>
            </View>
          </View>
        ) : (
          <View style={styles.btnInner}>
            <Icon name="users" size="lg" color="inverse" />
            <View>
              <Text style={{ color: colors.text.inverse, fontWeight: '800', fontSize: 14 }}>Worker Choose Karo</Text>
              <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 11 }}>List se khud select karein</Text>
            </View>
          </View>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginHorizontal: spacing.lg, marginTop: spacing.lg },
  summary: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.md },
  btnInner: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  instantBtn: { borderRadius: radii.lg, padding: spacing.lg, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.5 },
});
