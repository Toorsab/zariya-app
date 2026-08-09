import React from 'react';
import { View, TextInput, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { Video, ResizeMode } from 'expo-av';
import { Text, Button } from '../../ui';
import { Image } from '../../ui/Image';
import { colors, spacing, radii } from '../../../theme/tokens';

export default function CnicStep({
  cnic,
  onChangeCnic,
  cnicFrontUri,
  cnicFrontUrl,
  cnicFrontUploading,
  cnicBackUri,
  cnicBackUrl,
  cnicBackUploading,
  onPickCnicPhoto,
  canProceed,
  onNext,
}) {
  return (
    <View>
      <Text style={styles.icon}>🪪</Text>
      <Text style={styles.title}>CNIC Number</Text>
      <Text style={styles.desc}>Apna valid CNIC number daalen</Text>
      <TextInput
        style={styles.input}
        placeholder="XXXXX-XXXXXXX-X"
        value={cnic}
        onChangeText={onChangeCnic}
        keyboardType="numeric"
        maxLength={15}
        placeholderTextColor={colors.text.muted}
        autoFocus
      />

      <Text style={styles.label}>CNIC ki Photos Lagayen</Text>
      <Text style={styles.guideCaption}>🪪 CNIC ko frame ke andar rakhein</Text>
      <View style={styles.photoRow}>
        <View style={styles.photoCol}>
          <TouchableOpacity style={styles.photoBtn} onPress={() => onPickCnicPhoto('front')} disabled={cnicFrontUploading}>
            {cnicFrontUploading ? (
              <ActivityIndicator color={colors.brand.default} size="small" />
            ) : cnicFrontUri ? (
              <Image source={{ uri: cnicFrontUri }} style={styles.thumb} />
            ) : (
              <>
                <Text style={styles.photoIcon}>📷</Text>
                <Text style={styles.photoBtnText}>CNIC Front</Text>
              </>
            )}
          </TouchableOpacity>
          {cnicFrontUrl && <Text style={styles.photoDone}>✓ Upload ho gaya</Text>}
          {cnicFrontUrl && !cnicFrontUploading && (
            <TouchableOpacity onPress={() => onPickCnicPhoto('front')}>
              <Text style={styles.retakeText}>🔄 Dobara Lein</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.photoCol}>
          <TouchableOpacity style={styles.photoBtn} onPress={() => onPickCnicPhoto('back')} disabled={cnicBackUploading}>
            {cnicBackUploading ? (
              <ActivityIndicator color={colors.brand.default} size="small" />
            ) : cnicBackUri ? (
              <Image source={{ uri: cnicBackUri }} style={styles.thumb} />
            ) : (
              <>
                <Text style={styles.photoIcon}>📷</Text>
                <Text style={styles.photoBtnText}>CNIC Back</Text>
              </>
            )}
          </TouchableOpacity>
          {cnicBackUrl && <Text style={styles.photoDone}>✓ Upload ho gaya</Text>}
          {cnicBackUrl && !cnicBackUploading && (
            <TouchableOpacity onPress={() => onPickCnicPhoto('back')}>
              <Text style={styles.retakeText}>🔄 Dobara Lein</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      <View style={styles.infoBox}>
        <Text style={styles.infoText}>ℹ️ CNIC sirf verification ke liye use hoga — customers ko nahi dikhega</Text>
      </View>

      <Text style={styles.label}>📹 Verification Process Dekhein</Text>
      <View style={styles.videoWrap}>
        <Video
          source={require('../../../../assets/verification-tutorial.mp4')}
          style={styles.video}
          useNativeControls
          resizeMode={ResizeMode.CONTAIN}
          isLooping={false}
        />
      </View>
      <Text style={styles.videoCaption}>Yeh video dekhein taake verification process samajh aaye</Text>

      <Button disabled={!canProceed} onPress={onNext}>Aage Barhen →</Button>
    </View>
  );
}

const styles = StyleSheet.create({
  icon: { fontSize: 48, marginBottom: spacing.md },
  title: { fontSize: 24, fontWeight: '800', color: colors.text.primary, marginBottom: spacing.xs + 2 },
  desc: { fontSize: 14, color: colors.text.secondary, marginBottom: spacing.xl },
  input: {
    backgroundColor: colors.surface.card, borderRadius: radii.lg, padding: spacing.lg, fontSize: 16,
    color: colors.text.primary, borderWidth: 1, borderColor: colors.surface.border, marginBottom: spacing.md + 2, letterSpacing: 1,
  },
  label: { fontSize: 13, fontWeight: '700', color: colors.text.primary, marginBottom: spacing.sm + 2 },
  photoRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.lg },
  photoCol: { flex: 1, alignItems: 'center' },
  photoBtn: {
    width: '100%', height: 90, borderRadius: radii.lg, backgroundColor: colors.surface.card,
    borderWidth: 2, borderColor: colors.surface.border, borderStyle: 'dashed',
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  },
  photoIcon: { fontSize: 24, marginBottom: spacing.xs },
  photoBtnText: { fontSize: 12, fontWeight: '700', color: colors.text.secondary },
  thumb: { width: 80, height: 80, borderRadius: radii.sm + 4 },
  photoDone: { fontSize: 11, color: colors.semantic.success, fontWeight: '700', marginTop: spacing.xs + 2 },
  retakeText: { fontSize: 11, color: colors.brand.default, fontWeight: '700', marginTop: spacing.xs },
  guideCaption: { fontSize: 12, color: colors.text.secondary, marginBottom: spacing.sm },
  infoBox: {
    backgroundColor: colors.semantic.infoLight, borderRadius: radii.md, padding: spacing.md,
    marginBottom: spacing.lg, borderWidth: 1, borderColor: colors.semantic.info + '55',
  },
  infoText: { fontSize: 12, color: colors.semantic.info, lineHeight: 18 },
  videoWrap: { borderRadius: radii.lg, overflow: 'hidden', backgroundColor: '#000', marginBottom: spacing.sm },
  video: { width: '100%', height: 200 },
  videoCaption: { fontSize: 11, color: colors.text.muted, marginBottom: spacing.xl, textAlign: 'center' },
});
