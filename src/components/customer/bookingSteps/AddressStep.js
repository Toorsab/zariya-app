import React from 'react';
import { View, TextInput, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { Text, Icon } from '../../ui';
import { spacing, radii } from '../../../theme/tokens';
import { useTheme } from "../../../theme/ThemeContext";
export default function AddressStep({
  iconName,
  combinedName,
  selectedServices,
  totalPrice,
  accent,
  locatingAddress,
  onUseCurrentLocation,
  address,
  onChangeAddress,
  geocodingAddress,
  addressCoords,
  onNext
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  return <View style={styles.stepContent}>
      <Text style={styles.title}>What's the address?</Text>
      <Text style={styles.sub}>Where should the worker come — write it below</Text>

      <View style={styles.summaryCard}>
        <Text style={styles.summaryTitle}>Selected Services:</Text>
        <Text style={styles.summaryNames}><Icon name={iconName} size="xs" color="secondary" /> {combinedName}</Text>
        <View style={styles.summaryRowFlex}>
          <Text style={styles.summaryRow}>{selectedServices.length} services</Text>
          <Text style={[styles.summaryPrice, {
          color: accent
        }]}>Rs. {totalPrice}</Text>
        </View>
      </View>

      <TouchableOpacity style={styles.locateBtn} onPress={onUseCurrentLocation} disabled={locatingAddress}>
        {locatingAddress ? <ActivityIndicator color={accent} size="small" /> : <>
            <Icon name="crosshair" size="sm" color={accent} />
            <Text style={[styles.locateBtnText, {
          color: accent
        }]}> Use My Current Location</Text>
          </>}
      </TouchableOpacity>

      <TextInput style={[styles.input, styles.addressInput]} placeholder="House/shop address, street, area..." value={address} onChangeText={onChangeAddress} placeholderTextColor={colors.text.muted} multiline numberOfLines={3} autoFocus={!locatingAddress} />

      {/* ── Manually-typed addresses are searched on the map in the
          background too, same as GPS — so the worker always gets a
          real pin to navigate to instead of just free text. ────────── */}
      {!locatingAddress && address.trim().length >= 8 && <View style={styles.geocodeRow}>
          {geocodingAddress ? <>
              <ActivityIndicator color={colors.text.muted} size="small" />
              <Text style={styles.geocodeText}> Finding this on the map...</Text>
            </> : addressCoords ? <>
              <Icon name="map-pin" size="xs" color="secondary" />
              <Text style={styles.geocodeText}> Location found on the map</Text>
            </> : <Text style={styles.geocodeTextMuted}>Couldn't pin this on the map — the worker will still see your written address</Text>}
        </View>}

      <TouchableOpacity style={[styles.nextBtn, {
      backgroundColor: accent
    }, !address.trim() && styles.btnDisabled]} onPress={onNext} disabled={!address.trim()}>
        <Text style={styles.nextBtnText}>Review</Text>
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
  summaryCard: {
    backgroundColor: colors.brand.light,
    borderRadius: radii.md,
    padding: spacing.md + 2,
    marginBottom: spacing.lg
  },
  summaryTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.brand.dark,
    marginBottom: spacing.sm - 2,
    textTransform: 'uppercase'
  },
  summaryNames: {
    fontSize: 13,
    color: colors.text.primary,
    fontWeight: '700',
    marginBottom: spacing.sm - 2
  },
  summaryRowFlex: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  summaryRow: {
    fontSize: 13,
    color: colors.text.primary,
    fontWeight: '600',
    flex: 1
  },
  summaryPrice: {
    fontSize: 14,
    fontWeight: '800'
  },
  locateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brand.default + '1F',
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.brand.default + '4D'
  },
  locateBtnText: {
    fontSize: 13,
    fontWeight: '700'
  },
  input: {
    backgroundColor: colors.surface.card,
    borderRadius: radii.lg,
    padding: spacing.md + 2,
    fontSize: 14,
    color: colors.text.primary,
    borderWidth: 1,
    borderColor: colors.surface.border,
    marginTop: spacing.sm + 2,
    marginBottom: spacing.sm + 2
  },
  addressInput: {
    minHeight: 90,
    textAlignVertical: 'top'
  },
  geocodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm + 2,
    paddingHorizontal: 2
  },
  geocodeText: {
    fontSize: 12,
    color: colors.text.secondary
  },
  geocodeTextMuted: {
    fontSize: 12,
    color: colors.text.muted,
    flexShrink: 1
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