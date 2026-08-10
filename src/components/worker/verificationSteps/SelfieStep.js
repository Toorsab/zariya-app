import React from 'react';
import { View, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { Text, Button, Icon } from '../../ui';
import { Image } from '../../ui/Image';
import { colors, spacing, radii } from '../../../theme/tokens';

export default function SelfieStep({
  selfieUri,
  selfieUrl,
  selfieUploading,
  onTakeSelfie,
  onRetake,
  onNext,
}) {
  return (
    <View>
      <Icon name="camera" size={48} color="default" style={styles.icon} />
      <Text style={styles.title}>Selfie Lein</Text>
      <Text style={styles.desc}>
        CNIC haath mein pakad ke apni selfie lein — yeh anti-fraud ke liye zaroori hai
      </Text>

      {selfieUri ? (
        <View>
          <Image source={{ uri: selfieUri }} style={styles.preview} />
          {selfieUploading && (
            <View style={styles.uploadingRow}>
              <ActivityIndicator color={colors.brand.default} size="small" />
              <Text style={styles.uploadingText}>Upload ho raha hai...</Text>
            </View>
          )}
          <TouchableOpacity style={styles.retakeBtn} onPress={onRetake} disabled={selfieUploading}>
            <Icon name="refresh-cw" size="sm" color="secondary" />
            <Text style={styles.retakeBtnText}>Dobara Lein</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity style={styles.placeholder} onPress={onTakeSelfie}>
          <Icon name="camera" size="xl" color="secondary" style={styles.placeholderIcon} />
          <Text style={styles.placeholderText}>Selfie Lein</Text>
        </TouchableOpacity>
      )}

      <View style={styles.infoBox}>
        <View style={styles.infoRow}>
          <Icon name="info" size="sm" color="info" />
          <Text style={styles.infoText}>Yeh selfie sirf verification ke liye use hogi — customers ko nahi dikhegi</Text>
        </View>
      </View>

      <Button disabled={!selfieUrl || selfieUploading} onPress={onNext}>Aage Barhen →</Button>
    </View>
  );
}

const styles = StyleSheet.create({
  icon: { marginBottom: spacing.md },
  title: { fontSize: 24, fontWeight: '800', color: colors.text.primary, marginBottom: spacing.xs + 2 },
  desc: { fontSize: 14, color: colors.text.secondary, marginBottom: spacing.xl },
  placeholder: {
    backgroundColor: colors.surface.card, borderRadius: radii.xl, borderWidth: 2, borderColor: colors.surface.border,
    borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', paddingVertical: 50, marginBottom: spacing.lg,
  },
  placeholderIcon: { marginBottom: spacing.md - 2 },
  placeholderText: { fontSize: 15, fontWeight: '700', color: colors.text.secondary },
  preview: { width: '100%', aspectRatio: 1, borderRadius: radii.xl, marginBottom: spacing.md, backgroundColor: '#000' },
  uploadingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, marginBottom: spacing.md },
  uploadingText: { fontSize: 12, color: colors.text.secondary },
  retakeBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs + 2,
    backgroundColor: colors.surface.background, borderRadius: radii.md, padding: spacing.md,
    borderWidth: 1, borderColor: colors.surface.border, marginBottom: spacing.lg,
  },
  retakeBtnText: { color: colors.text.secondary, fontWeight: '700', fontSize: 14 },
  infoBox: {
    backgroundColor: colors.semantic.infoLight, borderRadius: radii.md, padding: spacing.md,
    marginBottom: spacing.lg, borderWidth: 1, borderColor: colors.semantic.info + '55',
  },
  infoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  infoText: { flex: 1, fontSize: 12, color: colors.semantic.info, lineHeight: 18 },
});
