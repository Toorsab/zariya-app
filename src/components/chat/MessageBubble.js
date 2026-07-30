import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { colors, spacing, radii } from '../../theme/tokens';

// Format a timestamp as a short local time like "3:07 PM".
// Copied verbatim from ChatScreen.js's original private helper — same
// try/catch, same locale args — so extracting this component changes
// nothing about what gets displayed.
function fmtTime(iso) {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  } catch (_) {
    return '';
  }
}

// Format seconds as "m:ss" for voice message bubbles. Copied verbatim from
// ChatScreen.js's original private helper.
function fmtDuration(totalSeconds) {
  const s = Math.max(0, Math.round(totalSeconds || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

// PERFORMANCE: previously this whole bubble was an inline arrow function
// (ChatScreen's `renderItem`) — a new JSX tree was built for every message
// on every render of the screen (e.g. every time a new message arrived),
// and every bubble on screen re-rendered even if its own content hadn't
// changed. Extracting it into its own component wrapped in React.memo lets
// a bubble skip re-rendering when its own props are unchanged. Same JSX,
// same styles, same behavior — no logic moved or altered.
function MessageBubble({ item, mine, isPlaying, onPlayVoice }) {
  const isVoice = item.message_type === 'voice';
  return (
    <View style={[styles.bubbleRow, mine ? styles.rowMine : styles.rowTheirs]}>
      <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleTheirs]}>
        {isVoice ? (
          <TouchableOpacity style={styles.voiceRow} onPress={() => onPlayVoice(item)}>
            <View style={[styles.voicePlayBtn, mine ? styles.voicePlayBtnMine : styles.voicePlayBtnTheirs]}>
              <Text style={styles.voicePlayIcon}>{isPlaying ? '⏸' : '▶'}</Text>
            </View>
            <View style={styles.voiceWaveBar}>
              <View style={[styles.voiceWaveFill, mine ? styles.voiceWaveFillMine : styles.voiceWaveFillTheirs]} />
            </View>
            <Text style={[styles.voiceDuration, mine ? styles.msgTextMine : styles.msgTextTheirs]}>
              {fmtDuration(item.voice_duration_seconds)}
            </Text>
          </TouchableOpacity>
        ) : (
          <Text style={[styles.msgText, mine ? styles.msgTextMine : styles.msgTextTheirs]}>
            {item.text}
          </Text>
        )}
        <View style={styles.metaRow}>
          <Text style={[styles.timeText, mine ? styles.timeMine : styles.timeTheirs]}>
            {fmtTime(item.created_at)}
          </Text>
          {mine && (
            <Text style={styles.readTick}>{item.read_at ? '✓✓' : '✓'}</Text>
          )}
        </View>
      </View>
    </View>
  );
}

export default React.memo(MessageBubble);

const styles = StyleSheet.create({
  bubbleRow: { marginVertical: 3, flexDirection: 'row' },
  rowMine: { justifyContent: 'flex-end' },
  rowTheirs: { justifyContent: 'flex-start' },
  bubble: { maxWidth: '80%', borderRadius: radii.lg + 2, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  bubbleMine: { backgroundColor: colors.brand.default, borderBottomRightRadius: 4 },
  bubbleTheirs: { backgroundColor: colors.surface.darkAlt, borderBottomLeftRadius: 4 },
  msgText: { fontSize: 15, lineHeight: 20 },
  msgTextMine: { color: colors.text.onBrand },
  msgTextTheirs: { color: colors.text.inverse },
  metaRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', marginTop: 3 },
  timeText: { fontSize: 10 },
  timeMine: { color: colors.text.onBrandMuted },
  timeTheirs: { color: colors.text.muted },
  readTick: { color: colors.text.onBrandMuted, fontSize: 10, marginLeft: spacing.xs, fontWeight: '700' },

  // ── Voice message bubble ──────────────────────────────────────────────────
  voiceRow: { flexDirection: 'row', alignItems: 'center', minWidth: 160, paddingVertical: 2 },
  voicePlayBtn: {
    width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center',
    marginRight: spacing.sm,
  },
  voicePlayBtnMine: { backgroundColor: 'rgba(0,0,0,0.15)' },
  voicePlayBtnTheirs: { backgroundColor: 'rgba(245,166,35,0.2)' },
  voicePlayIcon: { fontSize: 13 },
  voiceWaveBar: {
    flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(0,0,0,0.15)', marginRight: spacing.sm, overflow: 'hidden',
  },
  voiceWaveFill: { width: '40%', height: '100%', borderRadius: 2 },
  voiceWaveFillMine: { backgroundColor: 'rgba(0,0,0,0.35)' },
  voiceWaveFillTheirs: { backgroundColor: colors.brand.default },
  voiceDuration: { fontSize: 12, fontWeight: '600' },
});
