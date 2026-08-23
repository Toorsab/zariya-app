import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text, Icon } from '../ui';
import { spacing, radii } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
export const STEPS = [{
  id: 1,
  title: 'CNIC Number',
  icon: 'credit-card',
  desc: 'Confirm your CNIC number'
}, {
  id: 2,
  title: 'Phone Verify',
  icon: 'smartphone',
  desc: 'Confirm your phone number'
}, {
  id: 3,
  title: 'Trade Confirm',
  icon: 'tool',
  desc: 'Confirm your trade'
}, {
  id: 4,
  title: 'Take Selfie',
  icon: 'camera',
  desc: 'Take a selfie with your CNIC'
}, {
  id: 5,
  title: 'Submit',
  icon: 'check',
  desc: 'Send request'
}];
export default function VerificationHeader({
  step,
  onBack,
  skipPhoneStep
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  // Phone+password signups already verified their number at signup (see
  // VerificationScreen.js's phoneAlreadyVerified) and never see step 2, so
  // the progress indicator drops it too rather than showing a step they'll
  // never visit.
  const visibleSteps = skipPhoneStep ? STEPS.filter(s => s.id !== 2) : STEPS;
  const displayIndex = visibleSteps.findIndex(s => s.id === step) + 1;
  return <>
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={styles.backLinkWrap} hitSlop={{
        top: 8,
        bottom: 8,
        left: 8,
        right: 8
      }}>
          <Icon name="chevron-left" size="sm" color="default" />
          <Text style={styles.backLink}> Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Verification</Text>
        <Text style={styles.headerSub}>Step {displayIndex} of {visibleSteps.length}</Text>
      </View>

      <View style={styles.progressRow}>
        {visibleSteps.map((s, i) => <View key={s.id} style={styles.progressItem}>
            <View style={[styles.progressCircle, step >= s.id && styles.progressCircleActive]}>
              {step > s.id ? <Icon name="check" size="xs" color="onBrand" /> : <Text style={[styles.progressNum, step >= s.id && styles.progressNumActive]}>{i + 1}</Text>}
            </View>
            {i < visibleSteps.length - 1 && <View style={[styles.progressLine, step > s.id && styles.progressLineActive]} />}
          </View>)}
      </View>
    </>;
}
// THEME FIX (#Issueii): header/progress bar were pinned to the always-dark
// surface.dark/darkAlt tokens — now follow the active theme.
const createStyles = colors => StyleSheet.create({
  header: {
    backgroundColor: colors.surface.card,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: 55,
    paddingBottom: spacing.lg
  },
  backLinkWrap: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  backLink: {
    color: colors.brand.default,
    fontSize: 14,
    fontWeight: '600'
  },
  headerTitle: {
    color: colors.text.primary,
    fontSize: 17,
    fontWeight: '800'
  },
  headerSub: {
    color: colors.text.muted,
    fontSize: 12
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.xl,
    backgroundColor: colors.surface.card,
    borderBottomLeftRadius: radii.xl,
    borderBottomRightRadius: radii.xl,
    marginBottom: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.surface.border
  },
  progressItem: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1
  },
  progressCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.surface.cardAlt,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.surface.cardAlt
  },
  progressCircleActive: {
    backgroundColor: colors.brand.default,
    borderColor: colors.brand.default
  },
  progressNum: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.text.muted
  },
  progressNumActive: {
    color: colors.text.onBrand
  },
  progressLine: {
    flex: 1,
    height: 2,
    backgroundColor: colors.surface.cardAlt,
    marginHorizontal: spacing.xs
  },
  progressLineActive: {
    backgroundColor: colors.brand.default
  }
});