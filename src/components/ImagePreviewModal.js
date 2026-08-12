import React from 'react';
import { Modal, View, TouchableOpacity, Image, StyleSheet } from 'react-native';
import { Icon } from './ui';
import { colors, spacing } from '../theme/tokens';

// ImagePreviewModal — generic full-screen photo preview. Tap the backdrop
// or the close button to dismiss. Used for the worker's own profile photo
// (WorkerHeader avatar tap) but written generically enough to reuse
// anywhere a "tap thumbnail to see it bigger" affordance is needed.
export default function ImagePreviewModal({ visible, uri, onClose }) {
  if (!uri) return null;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose}>
        <TouchableOpacity style={styles.closeBtn} onPress={onClose} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
          <Icon name="x" size="md" color="inverse" />
        </TouchableOpacity>
        <Image source={{ uri }} style={styles.image} resizeMode="contain" />
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    width: '92%',
    height: '70%',
  },
  closeBtn: {
    position: 'absolute',
    top: 55,
    right: spacing.xl,
    zIndex: 10,
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 20,
    padding: spacing.sm,
  },
});
