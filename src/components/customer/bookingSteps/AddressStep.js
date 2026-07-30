import React from 'react';
import { View, TextInput, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { Text } from '../../ui';
import { colors, spacing, radii } from '../../../theme/tokens';

export default function AddressStep({
  icon,
  combinedName,
  selectedServices,
  totalPrice,
  selectedDate,
  selectedSlot,
  formatScheduledDate,
  timeSlotLabel,
  accent,
  locatingAddress,
  onUseCurrentLocation,
  address,
  onChangeAddress,
  onNext,
}) {
  return (
    <View style={styles.stepContent}>
      <Text style={styles.title}>Apna Address?</Text>
      <Text style={styles.sub}>Worker kahan aaye — seedha likhein</Text>

      <View style={styles.summaryCard}>
        <Text style={styles.summaryTitle}>Selected Services:</Text>
        <Text style={styles.summaryNames}>{icon} {combinedName}</Text>
        <View style={styles.summaryRowFlex}>
          <Text style={styles.summaryRow}>{selectedServices.length} kaam</Text>
          <Text style={[styles.summaryPrice, { color: accent }]}>Rs. {totalPrice}</Text>
        </View>
        <View style={styles.summaryRowFlex}>
          <Text style={styles.summaryRow}>📅 {formatScheduledDate(selectedDate)}</Text>
          <Text style={styles.summaryRow}>{timeSlotLabel(selectedSlot)}</Text>
        </View>
      </View>

      <TouchableOpacity style={styles.locateBtn} onPress={onUseCurrentLocation} disabled={locatingAddress}>
        {locatingAddress ? (
          <ActivityIndicator color={accent} size="small" />
        ) : (
          <Text style={[styles.locateBtnText, { color: accent }]}>📍 Use My Current Location</Text>
        )}
      </TouchableOpacity>

      <TextInput
        style={[styles.input, styles.addressInput]}
        placeholder="Ghar/dukaan ka address, gali, mohalla..."
        value={address}
        onChangeText={onChangeAddress}
        placeholderTextColor={colors.text.muted}
        multiline
        numberOfLines={3}
        autoFocus={!locatingAddress}
      />

      <TouchableOpacity
        style={[styles.nextBtn, { backgroundColor: accent }, !address.trim() && styles.btnDisabled]}
        onPress={onNext}
        disabled={!address.trim()}>
        <Text style={styles.nextBtnText}>Review Karein →</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  stepContent: { paddingBottom: 40 },
  title: { fontSize: 22, fontWeight: '800', color: colors.text.primary, marginBottom: spacing.sm - 2 },
  sub: { fontSize: 13, color: colors.text.secondary, marginBottom: spacing.xl },
  summaryCard: { backgroundColor: colors.brand.light, borderRadius: radii.md, padding: spacing.md + 2, marginBottom: spacing.lg },
  summaryTitle: { fontSize: 11, fontWeight: '700', color: colors.brand.dark, marginBottom: spacing.sm - 2, textTransform: 'uppercase' },
  summaryNames: { fontSize: 13, color: colors.text.primary, fontWeight: '700', marginBottom: spacing.sm - 2 },
  summaryRowFlex: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  summaryRow: { fontSize: 13, color: colors.text.primary, fontWeight: '600', flex: 1 },
  summaryPrice: { fontSize: 14, fontWeight: '800' },
  locateBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.brand.default + '1F', borderRadius: radii.md,
    paddingVertical: spacing.md, marginBottom: spacing.md,
    borderWidth: 1, borderColor: colors.brand.default + '4D',
  },
  locateBtnText: { fontSize: 13, fontWeight: '700' },
  input: {
    backgroundColor: colors.surface.card, borderRadius: radii.lg, padding: spacing.md + 2,
    fontSize: 14, color: colors.text.primary, borderWidth: 1, borderColor: colors.surface.border,
    marginTop: spacing.sm + 2, marginBottom: spacing.sm + 2,
  },
  addressInput: { minHeight: 90, textAlignVertical: 'top' },
  nextBtn: { borderRadius: radii.lg, padding: spacing.lg, alignItems: 'center', marginTop: spacing.sm },
  nextBtnText: { color: colors.text.inverse, fontWeight: '700', fontSize: 15 },
  btnDisabled: { opacity: 0.4 },
});
