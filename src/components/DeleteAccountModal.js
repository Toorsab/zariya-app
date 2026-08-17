import React, { useState } from 'react';
import { View, Modal, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { Text, Icon } from './ui';
import { spacing, radii } from '../theme/tokens';

// Self-service "Delete Account" confirmation modal. Two taps by design —
// no typing "DELETE" or password re-entry — just a clear warning and a
// Continue button, then a loading state while the delete-my-account edge
// function runs.
import { useTheme } from "../theme/ThemeContext";
export default function DeleteAccountModal({
  visible,
  onClose,
  onConfirm
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const handleClose = () => {
    if (loading) return; // don't allow dismissing mid-request
    setError(null);
    onClose();
  };
  const handleConfirm = async () => {
    setError(null);
    setLoading(true);
    try {
      await onConfirm();
      // On success, onConfirm already clears the session — navigation
      // switches to AuthStack on its own, unmounting this modal.
    } catch (e) {
      setLoading(false);
      setError(e?.message || 'Could not delete account. Please try again.');
    }
  };
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.iconWrap}>
            <Icon name="alert-triangle" size="xl" color="danger" />
          </View>
          <Text style={styles.title}>Delete Account?</Text>
          <Text style={styles.desc}>
            This action is permanent. Your login access will be gone forever,
            and your personal information (name, phone, photos) will be removed.
          </Text>

          {error && <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>}

          <TouchableOpacity style={[styles.confirmBtn, loading && styles.confirmBtnDisabled]} onPress={handleConfirm} disabled={loading}>
            {loading ? <ActivityIndicator color={colors.text.inverse} size="small" /> : <Text style={styles.confirmBtnText}>Continue</Text>}
          </TouchableOpacity>

          <TouchableOpacity onPress={handleClose} style={styles.cancelBtn} disabled={loading}>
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
    backgroundColor: colors.semantic.dangerLight,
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
  errorBox: {
    backgroundColor: colors.semantic.dangerLight,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.lg,
    width: '100%'
  },
  errorText: {
    color: colors.semantic.danger,
    fontSize: 12,
    textAlign: 'center'
  },
  confirmBtn: {
    backgroundColor: colors.semantic.danger,
    borderRadius: radii.pill,
    paddingVertical: spacing.lg,
    alignItems: 'center',
    width: '100%',
    marginBottom: spacing.sm
  },
  confirmBtnDisabled: {
    opacity: 0.7
  },
  confirmBtnText: {
    color: colors.text.inverse,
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