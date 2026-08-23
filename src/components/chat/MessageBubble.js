import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated } from 'react-native';
import Icon from '../ui/Icon';
import { spacing, radii } from '../../theme/tokens';

// Format a timestamp as a short local time like "3:07 PM".
// Copied verbatim from ChatScreen.js's original private helper — same
// try/catch, same locale args — so extracting this component changes
// nothing about what gets displayed.
import { useTheme } from "../../theme/ThemeContext";
function fmtTime(iso) {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit'
    });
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

// Generate a deterministic pseudo-waveform pattern based on message ID.
// This gives a consistent "waveform" look without needing actual audio analysis.
// Returns an array of 20 values between 0.15 and 1.0 representing relative bar heights.
function generateWaveform(seed) {
  // Simple deterministic PRNG from seed string
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash << 5) - hash + seed.charCodeAt(i);
    hash |= 0; // to 32bit int
  }
  const values = [];
  for (let i = 0; i < 20; i++) {
    hash = hash * 1664525 + 1013904223 & 0xffffffff;
    // Map to 0.15 - 1.0 range
    values.push(0.15 + hash / 0xffffffff * 0.85);
  }
  return values;
}

// PERFORMANCE: previously this whole bubble was an inline arrow function
// (ChatScreen's `renderItem`) — a new JSX tree was built for every message
// on every render of the screen (e.g. every time a new message arrived),
// and every bubble on screen re-rendered even if its own content hadn't
// changed. Extracting it into its own component wrapped in React.memo lets
// a bubble skip re-rendering when its own props are unchanged. Same JSX,
// same styles, same behavior — no logic moved or altered.
function MessageBubble({
  item,
  mine,
  isPlaying,
  onPlayVoice
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  const isVoice = item.message_type === 'voice';
  // Retention cron nulls voice_url after 30 days (keeps the row so chat
  // history doesn't show a gap) — render that state as a plain expired
  // notice instead of a play button that would fail when tapped.
  const isExpiredVoice = isVoice && !item.voice_url;
  const waveform = isVoice && !isExpiredVoice ? generateWaveform(item.id) : null;
  return <View style={[styles.bubbleRow, mine ? styles.rowMine : styles.rowTheirs]}>
      <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleTheirs]}>
        {isExpiredVoice ? <View style={styles.voiceRow}>
            <Icon name="mic-off" size="xs" color={mine ? colors.text.onBrandMuted : colors.text.muted} />
            <Text style={[styles.voiceExpiredText, mine ? styles.msgTextMine : styles.msgTextTheirs]}>
              Voice message expired
            </Text>
          </View> : isVoice ? <TouchableOpacity style={styles.voiceRow} onPress={() => onPlayVoice(item)}>
            <View style={[styles.voicePlayBtn, mine ? styles.voicePlayBtnMine : styles.voicePlayBtnTheirs]}>
              <Icon name={isPlaying ? 'pause' : 'play'} size="xs" color={mine ? colors.text.onBrand : colors.brand.default} />
            </View>
            <View style={styles.voiceWaveContainer}>
              {waveform.map((height, idx) => <View key={idx} style={[styles.voiceWaveBar, mine ? styles.voiceWaveBarMine : styles.voiceWaveBarTheirs, {
            height: Math.round(20 * height)
          }]} />)}
            </View>
            <Text style={[styles.voiceDuration, mine ? styles.msgTextMine : styles.msgTextTheirs]}>
              {fmtDuration(item.voice_duration_seconds)}
            </Text>
          </TouchableOpacity> : <Text style={[styles.msgText, mine ? styles.msgTextMine : styles.msgTextTheirs]}>
            {item.text}
          </Text>}
        <View style={styles.metaRow}>
          <Text style={[styles.timeText, mine ? styles.timeMine : styles.timeTheirs]}>
            {fmtTime(item.created_at)}
          </Text>
          {mine && <Icon name={item.read_at ? 'check-circle' : 'check'} size="xs" color={colors.text.onBrandMuted} style={{
          marginLeft: spacing.xs
        }} />}
        </View>
      </View>
    </View>;
}
export default React.memo(MessageBubble);
const createStyles = colors => StyleSheet.create({
  bubbleRow: {
    marginVertical: 3,
    flexDirection: 'row'
  },
  rowMine: {
    justifyContent: 'flex-end'
  },
  rowTheirs: {
    justifyContent: 'flex-start'
  },
  bubble: {
    maxWidth: '80%',
    borderRadius: radii.lg + 2,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm
  },
  bubbleMine: {
    backgroundColor: colors.brand.default,
    borderBottomRightRadius: 4
  },
  // THEME FIX (#Issueii): "their" bubble was pinned to the always-dark
  // surface.darkAlt token — now follows the active theme (WhatsApp-style:
  // a light gray bubble in Light mode, dark gray in Dark mode).
  bubbleTheirs: {
    backgroundColor: colors.surface.cardAlt,
    borderBottomLeftRadius: 4
  },
  msgText: {
    fontSize: 15,
    lineHeight: 20
  },
  msgTextMine: {
    color: colors.text.onBrand
  },
  msgTextTheirs: {
    color: colors.text.primary
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
    marginTop: 3
  },
  timeText: {
    fontSize: 10
  },
  timeMine: {
    color: colors.text.onBrandMuted
  },
  timeTheirs: {
    color: colors.text.muted
  },
  readTick: {
    color: colors.text.onBrandMuted,
    fontSize: 10,
    marginLeft: spacing.xs,
    fontWeight: '700'
  },
  // ── Voice message bubble ──────────────────────────────────────────────────
  voiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 160,
    paddingVertical: 2
  },
  voicePlayBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm
  },
  voicePlayBtnMine: {
    backgroundColor: 'rgba(0,0,0,0.15)'
  },
  voicePlayBtnTheirs: {
    backgroundColor: 'rgba(245,166,35,0.2)'
  },
  voicePlayIcon: {
    fontSize: 13
  },
  voiceWaveContainer: {
    flex: 1,
    height: 20,
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginRight: spacing.sm,
    justifyContent: 'space-between'
  },
  voiceWaveBar: {
    width: 3,
    borderRadius: 1.5
  },
  voiceWaveBarMine: {
    backgroundColor: 'rgba(0,0,0,0.4)'
  },
  voiceWaveBarTheirs: {
    backgroundColor: colors.brand.default
  },
  voiceDuration: {
    fontSize: 12,
    fontWeight: '600',
    marginLeft: spacing.xs
  },
  voiceExpiredText: {
    fontSize: 13,
    fontStyle: 'italic',
    marginLeft: spacing.xs
  }
});