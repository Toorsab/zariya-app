import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text, LoadingState, ErrorState, EmptyState, Icon } from '../../ui';
import { colors, spacing, radii, elevation } from '../../../theme/tokens';

export default function ServiceSelectStep({
  loadingServices,
  loadError,
  subServices,
  selectedServices,
  totalPrice,
  accent,
  bg,
  onToggleService,
  onNext,
  onRetry,
}) {
  return (
    <View style={styles.stepContent}>
      <Text style={styles.title}>Kya Kaam Hai?</Text>
      <Text style={styles.sub}>Ek ya zyada kaam select karein — price pehle se pata hoga</Text>

      {loadingServices ? (
        <LoadingState fullScreen={false} color={accent} />
      ) : loadError ? (
        <ErrorState fullScreen={false} message="Services load nahi ho sakin" onRetry={onRetry} />
      ) : subServices.length === 0 ? (
        <EmptyState fullScreen={false} icon="tool" title="Abhi koi service available nahi" />
      ) : (
        subServices.map(s => {
          const isChecked = selectedServices.some(sel => sel.id === s.id);
          return (
            <TouchableOpacity
              key={s.id}
              style={[
                styles.card,
                isChecked && { borderColor: accent, backgroundColor: bg },
                s.is_general_visit && styles.generalCard,
              ]}
              onPress={() => onToggleService(s)}>
              <View style={[styles.checkbox, isChecked && { backgroundColor: accent, borderColor: accent }]}>
                {isChecked && <Icon name="check" size="xs" color="inverse" />}
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.nameRow}>
                  <Text style={[styles.cardName, isChecked && { color: accent, fontWeight: '800' }]}>
                    {s.name}
                  </Text>
                  {s.is_general_visit && (
                    <View style={styles.defaultTag}>
                      <Text style={styles.defaultTagText}>DEFAULT</Text>
                    </View>
                  )}
                </View>
                {s.description ? <Text style={styles.cardDesc}>{s.description}</Text> : null}
              </View>
              <Text style={[styles.price, { color: accent }]}>Rs. {s.price}</Text>
            </TouchableOpacity>
          );
        })
      )}

      {selectedServices.length > 0 && (
        <View style={styles.runningTotal}>
          <Text style={styles.runningTotalLabel}>{selectedServices.length} kaam select kiye</Text>
          <Text style={[styles.runningTotalPrice, { color: accent }]}>Rs. {totalPrice}</Text>
        </View>
      )}

      <TouchableOpacity
        style={[styles.nextBtn, { backgroundColor: accent }, selectedServices.length === 0 && styles.btnDisabled]}
        onPress={onNext}
        disabled={selectedServices.length === 0}>
        <Text style={styles.nextBtnText}>Aage Barhen</Text>
        <Icon name="arrow-right" size="sm" color="inverse" />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  stepContent: { paddingBottom: 40 },
  title: { fontSize: 22, fontWeight: '800', color: colors.text.primary, marginBottom: spacing.sm - 2 },
  sub: { fontSize: 13, color: colors.text.secondary, marginBottom: spacing.xl },
  card: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.surface.card, borderRadius: radii.lg, padding: spacing.lg, marginBottom: spacing.md - 2,
    borderWidth: 2, borderColor: colors.surface.border,
    ...elevation.flat,
  },
  checkbox: {
    width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: colors.surface.border,
    alignItems: 'center', justifyContent: 'center',
  },
  checkboxTick: { color: colors.text.inverse, fontSize: 13, fontWeight: '800' },
  generalCard: { borderStyle: 'dashed' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  cardName: { fontSize: 14, fontWeight: '700', color: colors.text.primary },
  cardDesc: { fontSize: 11, color: colors.text.muted, marginTop: 3 },
  defaultTag: { backgroundColor: colors.brand.light, borderRadius: 4, paddingHorizontal: spacing.sm - 2, paddingVertical: 2 },
  defaultTagText: { fontSize: 8, fontWeight: '800', color: colors.brand.dark },
  price: { fontSize: 15, fontWeight: '800' },
  empty: { padding: 30, alignItems: 'center' },
  emptyText: { color: colors.text.muted, fontSize: 13 },
  runningTotal: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: colors.surface.card, borderRadius: radii.md, padding: spacing.md + 2, marginTop: spacing.xs + 2, marginBottom: spacing.xs + 2,
    borderWidth: 1, borderColor: colors.surface.border,
  },
  runningTotalLabel: { fontSize: 12, color: colors.text.secondary, fontWeight: '600' },
  runningTotalPrice: { fontSize: 16, fontWeight: '800' },
  nextBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: radii.lg, padding: spacing.lg, marginTop: spacing.sm },
  nextBtnText: { color: colors.text.inverse, fontWeight: '700', fontSize: 15 },
  btnDisabled: { opacity: 0.4 },
});
