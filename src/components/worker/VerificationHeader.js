import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text, Icon } from '../ui';
import { colors, spacing, radii } from '../../theme/tokens';

export const STEPS = [
  { id: 1, title: 'CNIC Number', icon: 'credit-card', desc: 'Apna CNIC number confirm karein' },
  { id: 2, title: 'Phone Verify', icon: 'smartphone', desc: 'Phone number confirm karein' },
  { id: 3, title: 'Trade Confirm', icon: 'tool', desc: 'Apna hunar confirm karein' },
  { id: 4, title: 'Selfie Lein', icon: 'camera', desc: 'CNIC ke saath selfie lein' },
  { id: 5, title: 'Submit', icon: 'check', desc: 'Request bhejein' },
];

export default function VerificationHeader({ step, onBack }) {
  return (
    <>
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={styles.backLinkWrap} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Icon name="chevron-left" size="sm" color="default" />
          <Text style={styles.backLink}> Wapas</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Verification</Text>
        <Text style={styles.headerSub}>Step {step} of {STEPS.length}</Text>
      </View>

      <View style={styles.progressRow}>
        {STEPS.map((s, i) => (
          <View key={s.id} style={styles.progressItem}>
            <View style={[styles.progressCircle, step >= s.id && styles.progressCircleActive]}>
              {step > s.id ? (
                <Icon name="check" size="xs" color={colors.surface.darkBg} />
              ) : (
                <Text style={[styles.progressNum, step >= s.id && styles.progressNumActive]}>{s.id}</Text>
              )}
            </View>
            {i < STEPS.length - 1 && (
              <View style={[styles.progressLine, step > s.id && styles.progressLineActive]} />
            )}
          </View>
        ))}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: colors.surface.dark, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: spacing.lg, paddingTop: 55, paddingBottom: spacing.lg,
  },
  backLinkWrap: { flexDirection: 'row', alignItems: 'center' },
  backLink: { color: colors.brand.default, fontSize: 14, fontWeight: '600' },
  headerTitle: { color: colors.text.inverse, fontSize: 17, fontWeight: '800' },
  headerSub: { color: 'rgba(255,255,255,0.4)', fontSize: 12 },
  progressRow: {
    flexDirection: 'row', alignItems: 'center', padding: spacing.xl, backgroundColor: colors.surface.dark,
    borderBottomLeftRadius: radii.xl, borderBottomRightRadius: radii.xl, marginBottom: spacing.sm,
  },
  progressItem: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  progressCircle: {
    width: 30, height: 30, borderRadius: 15, backgroundColor: colors.surface.darkAlt,
    alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.surface.darkAlt,
  },
  progressCircleActive: { backgroundColor: colors.brand.default, borderColor: colors.brand.default },
  progressNum: { fontSize: 12, fontWeight: '800', color: colors.text.muted },
  progressNumActive: { color: colors.surface.darkBg },
  progressLine: { flex: 1, height: 2, backgroundColor: colors.surface.darkAlt, marginHorizontal: spacing.xs },
  progressLineActive: { backgroundColor: colors.brand.default },
});
