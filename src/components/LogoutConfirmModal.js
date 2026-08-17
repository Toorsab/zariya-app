import React from 'react';
import { View, Modal, TouchableOpacity, StyleSheet } from 'react-native';
import { Text, Icon } from './ui';
import { spacing, radii } from '../theme/tokens';

// LogoutConfirmModal — same two-tap confirm pattern as DeleteAccountModal
// (see DeleteAccountModal.js), reused wherever "Log Out" can be triggered
// (WorkerHeader on the home screen, AccountActionsCard on both profile
// screens, CustomerSidebar). Kept as a separate component rather than
// reusing DeleteAccountModal directly since logout isn't a destructive/
// irreversible action — neutral brand-colored button instead of danger red,
// and no loading/error state since signOut() is fire-and-forget.
import { useTheme } from "../theme/ThemeContext";
export default function LogoutConfirmModal({
  visible,
  onClose,
  onConfirm
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  const handleConfirm = () => {
    onClose();
    onConfirm();
  };
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.iconWrap}>
            <Icon name="log-out" size="xl" color="default" />
          </View>
          <Text style={styles.title}>Log Out?</Text>
          <Text style={styles.desc}>Aap dobara login kar ke wapas aa sakte hain anytime.</Text>

          <TouchableOpacity style={styles.confirmBtn} onPress={handleConfirm}>
            <Text style={styles.confirmBtnText}>Log Out</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={onClose} style={styles.cancelBtn}>
            <Text style={styles.cancelBtnText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>;
}
const createStyles = colors => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: colors.surface.card,
    borderRadius: radii.xl,
    padding: spacing.xxl,
    alignItems: 'center'
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.brand.light,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: spacing.sm
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.text.primary,
    marginBottom: spacing.sm,
    textAlign: 'center'
  },
  desc: {
    fontSize: 13,
    color: colors.text.secondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: spacing.xl
  },
  confirmBtn: {
    backgroundColor: colors.brand.default,
    borderRadius: radii.pill,
    paddingVertical: spacing.lg,
    alignItems: 'center',
    width: '100%',
    marginBottom: spacing.sm
  },
  confirmBtnText: {
    color: colors.text.onBrand,
    fontWeight: '800',
    fontSize: 15
  },
  cancelBtn: {
    paddingVertical: spacing.md,
    alignItems: 'center',
    width: '100%'
  },
  cancelBtnText: {
    color: colors.text.muted,
    fontSize: 13,
    fontWeight: '600'
  }
});