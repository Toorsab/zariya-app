import React from 'react';
import { View, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { Text } from '../ui';
import { colors, spacing, radii } from '../../theme/tokens';

export default function BookingConfirmBar({
  count,
  totalPrice,
  accentColor,
  confirmingInstant,
  confirmingManual,
  disabled,
  onInstantBook,
  onManualSelect,
}) {
  return (
    <View style={styles.wrap}>
      <View style={styles.summary}>
        <Text variant="caption" color="secondary">{count} kaam select kiye</Text>
        <Text variant="bodyStrong" style={{ color: accentColor }}>Total: Rs. {totalPrice}</Text>
      </View>

      <View style={styles.row}>
        <TouchableOpacity
          style={[styles.instantBtn, { backgroundColor: accentColor }, disabled && styles.disabled]}
          onPress={onInstantBook}
          disabled={disabled}
        >
          {confirmingInstant ? (
            <ActivityIndicator color={colors.text.inverse} size="small" />
          ) : (
            <View style={styles.btnInner}>
              <Text style={{ fontSize: 20 }}>🚀</Text>
              <View>
                <Text style={{ color: colors.text.inverse, fontWeight: '800', fontSize: 14 }}>Abhi Chahiye</Text>
                <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 11 }}>Nearest worker auto-assign</Text>
              </View>
            </View>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.manualBtn, { borderColor: accentColor }, disabled && styles.disabled]}
          onPress={onManualSelect}
          disabled={disabled}
        >
          {confirmingManual ? (
            <ActivityIndicator color={accentColor} size="small" />
          ) : (
            <View style={styles.btnInner}>
              <Text style={{ fontSize: 20 }}>👷</Text>
              <View>
                <Text style={{ color: accentColor, fontWeight: '800', fontSize: 14 }}>Worker Choose Karo</Text>
                <Text style={{ color: colors.text.secondary, fontSize: 11 }}>List se khud select karein</Text>
              </View>
            </View>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginHorizontal: spacing.lg, marginTop: spacing.lg },
  summary: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.md },
  row: { gap: spacing.md },
  btnInner: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  instantBtn: { borderRadius: radii.lg, padding: spacing.lg, alignItems: 'center', justifyContent: 'center' },
  manualBtn: { borderRadius: radii.lg, padding: spacing.lg, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  disabled: { opacity: 0.5 },
});
