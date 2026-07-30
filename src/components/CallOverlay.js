import React from 'react';
import { Modal, View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text } from './ui';
import { colors, spacing, radii } from '../theme/tokens';

// Usage (from CallProvider.js):
//   <CallOverlay
//     visible={showOverlay} phase={phase} otherName={call?.otherName}
//     durationText={durText} muted={muted} speaker={speaker}
//     onDecline={declineIncoming} onAccept={acceptIncoming}
//     onToggleMute={toggleMute} onToggleSpeaker={toggleSpeaker}
//     onEnd={() => endCall('ended')}
//   />
//
// Pure presentation — no call/Agora/Supabase logic lives here.
export default function CallOverlay({
  visible, phase, otherName, durationText,
  muted, speaker,
  onDecline, onAccept, onToggleMute, onToggleSpeaker, onEnd,
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onEnd}>
      <View style={styles.overlay}>
        <View style={styles.callCard}>
          <Text style={styles.avatar}>
            {(otherName?.[0] || '?').toUpperCase()}
          </Text>
          <Text style={styles.name} numberOfLines={1}>{otherName || 'User'}</Text>
          <Text style={styles.statusLine}>
            {phase === 'outgoing' && 'Call ho rahi hai...'}
            {phase === 'incoming' && '📞 Incoming call'}
            {phase === 'active' && durationText}
          </Text>

          {phase === 'incoming' ? (
            <View style={styles.rowBtns}>
              <TouchableOpacity style={[styles.roundBtn, styles.declineBtn]} onPress={onDecline}>
                <Text style={styles.roundIcon}>✕</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.roundBtn, styles.acceptBtn]} onPress={onAccept}>
                <Text style={styles.roundIcon}>📞</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              {phase === 'active' && (
                <View style={styles.rowBtns}>
                  <TouchableOpacity style={[styles.smallBtn, muted && styles.smallBtnOn]} onPress={onToggleMute}>
                    <Text style={styles.smallIcon}>{muted ? '🔇' : '🎙'}</Text>
                    <Text style={styles.smallLabel}>{muted ? 'Muted' : 'Mute'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.smallBtn, speaker && styles.smallBtnOn]} onPress={onToggleSpeaker}>
                    <Text style={styles.smallIcon}>🔊</Text>
                    <Text style={styles.smallLabel}>Speaker</Text>
                  </TouchableOpacity>
                </View>
              )}
              <TouchableOpacity style={[styles.roundBtn, styles.endBtn]} onPress={onEnd}>
                <Text style={styles.roundIcon}>✕</Text>
              </TouchableOpacity>
              <Text style={styles.endLabel}>
                {phase === 'outgoing' ? 'Cancel' : 'End call'}
              </Text>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // Full-bleed near-black scrim behind the call card — a dim overlay, not a
  // design-system surface, so it's kept as a literal rgba() per the
  // "overlay backgrounds are allowed" exception.
  overlay: { flex: 1, backgroundColor: 'rgba(6,6,12,0.96)', alignItems: 'center', justifyContent: 'center' },
  callCard: { alignItems: 'center', paddingHorizontal: spacing.xxl, width: '100%' },
  avatar: {
    width: 96, height: 96, borderRadius: 48, backgroundColor: colors.brand.default, color: colors.text.primary,
    fontSize: 40, fontWeight: '800', textAlign: 'center', textAlignVertical: 'center',
    lineHeight: 96, overflow: 'hidden', marginBottom: spacing.lg + 2,
  },
  name: { color: colors.text.inverse, fontSize: 24, fontWeight: '700' },
  statusLine: { color: colors.text.muted, fontSize: 15, marginTop: spacing.sm, marginBottom: spacing.xxxl + spacing.sm },
  rowBtns: { flexDirection: 'row', gap: spacing.xxxl + spacing.sm, marginBottom: spacing.xxl - 2 },
  roundBtn: { width: 68, height: 68, borderRadius: 34, alignItems: 'center', justifyContent: 'center' },
  acceptBtn: { backgroundColor: colors.semantic.success },
  declineBtn: { backgroundColor: colors.semantic.danger },
  endBtn: { backgroundColor: colors.semantic.danger },
  roundIcon: { fontSize: 26, color: colors.text.inverse },
  endLabel: { color: colors.text.muted, fontSize: 13, marginTop: spacing.sm },
  smallBtn: {
    alignItems: 'center', justifyContent: 'center', width: 84, height: 84, borderRadius: radii.lg + 2,
    backgroundColor: colors.surface.dark, borderWidth: 1, borderColor: colors.surface.darkAlt,
  },
  smallBtnOn: { borderColor: colors.brand.default, backgroundColor: colors.brand.default + '22' },
  smallIcon: { fontSize: 24 },
  smallLabel: { color: colors.text.muted, fontSize: 12, marginTop: spacing.xs },
});
