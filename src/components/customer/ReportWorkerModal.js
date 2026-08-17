import React from 'react';
import { View, TouchableOpacity, Modal, ActivityIndicator, StyleSheet } from 'react-native';
import { Text, Icon } from '../ui';
import { spacing, radii } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
const REPORT_REASONS = ['Was rude / misbehaved', 'Fraud or scam', 'Work was not done properly', 'Fake profile', 'Other'];
export default function ReportWorkerModal({
  visible,
  submitted,
  reason,
  setReason,
  submitting,
  onSubmit,
  onClose
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          {submitted ? <View style={styles.successWrap}>
              <View style={styles.successIconWrap}>
                <Icon name="check" size="lg" color="inverse" />
              </View>
              <Text style={styles.successTitle}>Report submitted.</Text>
              <Text style={styles.successDesc}>Admin will review it.</Text>
              <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
                <Text style={styles.closeBtnText}>OK</Text>
              </TouchableOpacity>
            </View> : <>
              <Text style={styles.title}>Report Worker</Text>
              <Text style={styles.subtitle}>This report will be sent to admin</Text>

              {REPORT_REASONS.map(r => <TouchableOpacity key={r} style={[styles.reasonCard, reason === r && styles.reasonCardActive]} onPress={() => setReason(r)}>
                  <Text style={[styles.reasonText, reason === r && styles.reasonTextActive]}>{r}</Text>
                  {reason === r && <Icon name="check" size="sm" color="default" />}
                </TouchableOpacity>)}

              <TouchableOpacity style={[styles.submitBtn, !reason && styles.submitBtnDisabled]} onPress={onSubmit} disabled={!reason || submitting}>
                {submitting ? <ActivityIndicator color={colors.text.inverse} /> : <Text style={styles.submitBtnText}>Submit Report</Text>}
              </TouchableOpacity>
              <TouchableOpacity onPress={onClose} style={{
            alignItems: 'center',
            padding: spacing.md
          }}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
            </>}
        </View>
      </View>
    </Modal>;
}
const createStyles = colors => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: spacing.xl
  },
  card: {
    backgroundColor: colors.surface.card,
    borderRadius: radii.xl,
    padding: spacing.xl
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.text.primary,
    marginBottom: spacing.xs
  },
  subtitle: {
    fontSize: 13,
    color: colors.text.secondary,
    marginBottom: spacing.lg
  },
  reasonCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1.5,
    borderColor: colors.surface.border,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.sm
  },
  reasonCardActive: {
    borderColor: colors.brand.default,
    backgroundColor: colors.brand.light
  },
  reasonText: {
    fontSize: 13,
    color: colors.text.primary,
    fontWeight: '600'
  },
  reasonTextActive: {
    color: colors.brand.dark
  },
  checkmark: {
    color: colors.brand.default,
    fontWeight: '800'
  },
  submitBtn: {
    backgroundColor: colors.brand.default,
    borderRadius: radii.pill,
    padding: spacing.lg,
    alignItems: 'center',
    marginTop: spacing.md
  },
  submitBtnDisabled: {
    opacity: 0.5
  },
  submitBtnText: {
    color: colors.text.inverse,
    fontWeight: '800',
    fontSize: 14
  },
  cancelText: {
    color: colors.text.muted,
    fontSize: 13
  },
  successWrap: {
    alignItems: 'center',
    paddingVertical: spacing.md
  },
  successIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.semantic.success,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md
  },
  successTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.text.primary,
    marginBottom: spacing.xs
  },
  successDesc: {
    fontSize: 13,
    color: colors.text.secondary,
    marginBottom: spacing.lg
  },
  closeBtn: {
    backgroundColor: colors.brand.default,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.xxl,
    paddingVertical: spacing.md
  },
  closeBtnText: {
    color: colors.text.inverse,
    fontWeight: '800',
    fontSize: 14
  }
});