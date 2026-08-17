import React from 'react';
import { Modal, View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text, Icon, Avatar } from './ui';
import { spacing, radii } from '../theme/tokens';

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
import { useTheme } from "../theme/ThemeContext";
export default function CallOverlay({
  visible,
  phase,
  otherName,
  durationText,
  muted,
  speaker,
  onDecline,
  onAccept,
  onToggleMute,
  onToggleSpeaker,
  onEnd
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onEnd}>
      <View style={styles.overlay}>
        <View style={styles.callCard}>
          <Avatar name={otherName} size={96} style={{
          marginBottom: spacing.lg + 2
        }} />
          <Text style={styles.name} numberOfLines={1}>{otherName || 'User'}</Text>
          <View style={styles.statusRow}>
            {phase === 'incoming' && <Icon name="phone-incoming" size="xs" color="muted" />}
            <Text style={styles.statusLine}>
              {phase === 'outgoing' && 'Calling...'}
              {phase === 'incoming' && ' Incoming call'}
              {phase === 'active' && durationText}
            </Text>
          </View>

          {phase === 'incoming' ? <View style={styles.rowBtns}>
              <TouchableOpacity style={[styles.roundBtn, styles.declineBtn]} onPress={onDecline}>
                <Icon name="phone-off" size="lg" color="inverse" />
              </TouchableOpacity>
              <TouchableOpacity style={[styles.roundBtn, styles.acceptBtn]} onPress={onAccept}>
                <Icon name="phone" size="lg" color="inverse" />
              </TouchableOpacity>
            </View> : <>
              {phase === 'active' && <View style={styles.rowBtns}>
                  <TouchableOpacity style={[styles.smallBtn, muted && styles.smallBtnOn]} onPress={onToggleMute}>
                    <Icon name={muted ? 'mic-off' : 'mic'} size="md" color="inverse" />
                    <Text style={styles.smallLabel}>{muted ? 'Muted' : 'Mute'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.smallBtn, speaker && styles.smallBtnOn]} onPress={onToggleSpeaker}>
                    <Icon name="volume-2" size="md" color="inverse" />
                    <Text style={styles.smallLabel}>Speaker</Text>
                  </TouchableOpacity>
                </View>}
              <TouchableOpacity style={[styles.roundBtn, styles.endBtn]} onPress={onEnd}>
                <Icon name="phone-off" size="lg" color="inverse" />
              </TouchableOpacity>
              <Text style={styles.endLabel}>
                {phase === 'outgoing' ? 'Cancel' : 'End call'}
              </Text>
            </>}
        </View>
      </View>
    </Modal>;
}
const createStyles = colors => StyleSheet.create({
  // Full-bleed near-black scrim behind the call card — a dim overlay, not a
  // design-system surface, so it's kept as a literal rgba() per the
  // "overlay backgrounds are allowed" exception.
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(6,6,12,0.96)',
    alignItems: 'center',
    justifyContent: 'center'
  },
  callCard: {
    alignItems: 'center',
    paddingHorizontal: spacing.xxl,
    width: '100%'
  },
  name: {
    color: colors.text.inverse,
    fontSize: 24,
    fontWeight: '700'
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: spacing.sm,
    marginBottom: spacing.xxxl + spacing.sm
  },
  statusLine: {
    color: colors.text.muted,
    fontSize: 15
  },
  rowBtns: {
    flexDirection: 'row',
    gap: spacing.xxxl + spacing.sm,
    marginBottom: spacing.xxl - 2
  },
  roundBtn: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center'
  },
  acceptBtn: {
    backgroundColor: colors.semantic.success
  },
  declineBtn: {
    backgroundColor: colors.semantic.danger
  },
  endBtn: {
    backgroundColor: colors.semantic.danger
  },
  endLabel: {
    color: colors.text.muted,
    fontSize: 13,
    marginTop: spacing.sm
  },
  smallBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 84,
    height: 84,
    borderRadius: radii.lg + 2,
    backgroundColor: colors.surface.dark,
    borderWidth: 1,
    borderColor: colors.surface.darkAlt
  },
  smallBtnOn: {
    borderColor: colors.brand.default,
    backgroundColor: colors.brand.default + '22'
  },
  smallLabel: {
    color: colors.text.muted,
    fontSize: 12,
    marginTop: spacing.xs
  }
});