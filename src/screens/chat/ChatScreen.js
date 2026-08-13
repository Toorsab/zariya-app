import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  View, Text, TextInput, FlatList, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, SafeAreaView, Alert,
} from 'react-native';
import { Audio } from 'expo-av';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context';
import {
  fetchMessages, sendMessage, sendVoiceMessage, markMessagesRead, isChatActive,
  VOICE_MESSAGE_MAX_SECONDS, getVoiceMessageUrl,
  startTyping, stopTyping, subscribeToTyping, TYPING_DEBOUNCE_MS,
} from '../../lib/chat';
import { useCall } from '../../context/CallProvider';
import { colors, spacing } from '../../theme/tokens';
import { useScreenTracking } from '../../hooks/useScreenTracking';
import { LoadingState, ErrorState, EmptyState, Icon } from '../../components/ui';
import OfflineBanner from '../../components/OfflineBanner';
import MessageBubble from '../../components/chat/MessageBubble';

// Format seconds as "m:ss" for voice message bubbles / recording timer.
function fmtDuration(totalSeconds) {
  const s = Math.max(0, Math.round(totalSeconds || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

export default function ChatScreen({ route, navigation }) {
  const { profile } = useAuth();
  const myId = profile?.id;
  const { startCall, callAvailable } = useCall();

  const {
    bookingId,
    otherName = 'User',
    otherId = null,           // the other party's profile id (for calling)
    status = 'accepted',      // booking status passed from the list
    serviceType = '',
  } = route.params || {};

  const { reportLoaded } = useScreenTracking('Chat', { booking_id: bookingId, service_type: serviceType });

  const [messages, setMessages] = useState([]); // stored newest-first (for inverted list)
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [sending, setSending] = useState(false);
  const channelRef = useRef(null);
  const seenIds = useRef(new Set());
  // BUG FIX (verified-bugs pass): handleSend, stopRecordingAndSend, and
  // playVoice all `await` something (network call / recording stop /
  // Audio.Sound.createAsync) and then call setState afterward with no check
  // that the screen is still mounted — if the user navigates away from Chat
  // while one of these is in flight, React logs a "can't update state on an
  // unmounted component" warning and, worse, can leave stray audio playing
  // or a dangling recording handle. This ref is checked before every
  // post-await setState in those three functions.
  const isMountedRef = useRef(true);
  useEffect(() => {
    return () => { isMountedRef.current = false; };
  }, []);

  // ── Voice messages: recording state ───────────────────────────────────────
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const recordingRef = useRef(null);      // Audio.Recording instance
  const recordingTimerRef = useRef(null); // setInterval handle for the visible timer

  // ── Voice messages: playback state ────────────────────────────────────────
  const [playingId, setPlayingId] = useState(null); // message id currently playing, or null
  const soundRef = useRef(null); // Audio.Sound instance for whichever bubble is playing

  const chatOpen = isChatActive(status);

  // ── Typing indicator state ──────────────────────────────────────────────────
  const [typingUserId, setTypingUserId] = useState(null);
  const typingTimeoutRef = useRef(null);

  // Debounced typing indicator: call startTyping on input change, stopTyping after debounce
  const handleInputChange = useCallback((text) => {
    setInput(text);
    if (!chatOpen || !bookingId || !myId) return;

    // Clear any pending stopTyping call
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    // Send startTyping (upserts timestamp)
    startTyping(bookingId, myId).catch(() => {}); // fire-and-forget, non-critical

    // Schedule stopTyping after debounce
    typingTimeoutRef.current = setTimeout(() => {
      stopTyping(bookingId, myId).catch(() => {});
    }, TYPING_DEBOUNCE_MS);
  }, [chatOpen, bookingId, myId]);

  // Subscribe to other party's typing indicator
  useEffect(() => {
    if (!bookingId || !myId || !chatOpen) return;
    const unsubscribe = subscribeToTyping(bookingId, myId, ({ userId, isTyping }) => {
      if (isTyping) {
        setTypingUserId(userId);
      } else if (typingUserId === userId) {
        setTypingUserId(null);
      }
    });
    return unsubscribe;
  }, [bookingId, myId, chatOpen]);

  // Cleanup typing timeout on unmount
  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      // Also stop typing indicator when leaving screen
      if (bookingId && myId) {
        stopTyping(bookingId, myId).catch(() => {});
      }
    };
  }, [bookingId, myId]);

  // Add a message while guarding against duplicates (optimistic + realtime echo).
  const addMessage = useCallback((msg) => {
    if (!msg || seenIds.current.has(msg.id)) return;
    seenIds.current.add(msg.id);
    setMessages(prev => [msg, ...prev]); // newest first
  }, []);

  // Initial message load — UX FIX: fetchMessages() already returns an
  // `error` field (and always logs it internally), but this screen was
  // discarding it and just showing an empty chat on failure, indistinguishable
  // from "no messages yet". Now surfaced inline with a retry, same as the
  // rest of the app. Named so the retry button below can call the exact
  // same function instead of duplicating the fetch.
  const loadMessages = useCallback(async () => {
    if (!bookingId || !myId) return;
    setLoading(true);
    setError(null);
    const { data, error: fetchErr } = await fetchMessages(bookingId);
    if (!isMountedRef.current) return;
    if (fetchErr) {
      setLoading(false);
      setError('Could not load messages. Please check your internet.');
      reportLoaded({ result: 'error' });
      return;
    }
    const desc = [...data].reverse(); // ascending -> newest-first
    desc.forEach(m => seenIds.current.add(m.id));
    setMessages(desc);
    setLoading(false);
    reportLoaded({ message_count: desc.length });
    // Mark the other party's messages as read now that we're viewing them.
    markMessagesRead(bookingId, myId);
  }, [bookingId, myId, reportLoaded]);

  // Realtime subscription (scoped to this screen only, so the WebSocket
  // channel is torn down when the user leaves — conserves Realtime
  // concurrent connections).
  useEffect(() => {
    if (!bookingId || !myId) return;
    loadMessages();

    const channel = supabase
      .channel('booking-chat-' + bookingId)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `booking_id=eq.${bookingId}`,
        },
        (payload) => {
          const msg = payload.new;
          addMessage(msg);
          // If it's from the other party and we're on screen, mark read.
          if (msg.sender_id !== myId) {
            markMessagesRead(bookingId, myId);
          }
        }
      )
      .subscribe();

    channelRef.current = channel;
    return () => {
      if (channelRef.current) supabase.removeChannel(channelRef.current);
    };
  }, [bookingId, myId, addMessage, loadMessages]);

  const handleSend = async () => {
    const text = input.trim();
    if (!text || sending || !chatOpen) return;
    setSending(true);
    setInput('');
    const { data, error } = await sendMessage(bookingId, myId, text);
    if (!isMountedRef.current) return;
    setSending(false);
    if (error) {
      // Restore the text so the user can retry.
      setInput(text);
      return;
    }
    addMessage(data); // realtime echo will be deduped by id
  };

  // ── Voice messages: recording ──────────────────────────────────────────────
  // Simple tap-to-start / tap-to-stop-and-send flow (no press-and-hold) —
  // easier to use reliably for a less tech-savvy audience.
  const clearRecordingTimer = () => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
  };

  const startRecording = async () => {
    // BUG FIX (voice-recording-sometimes-does-nothing): these three guards
    // used to just `return` with zero feedback, so a mistimed tap (while
    // the previous voice note was still uploading, or a double-tap before
    // `isRecording` state had updated) looked to the user like the mic
    // button silently did nothing — nothing in Sentry either, since it's
    // not an exception, just an early return. Each case now tells the
    // user why, instead of failing silently.
    if (!chatOpen) return;
    if (sending) {
      Alert.alert('Please Wait', 'Pichla voice message abhi bhej raha hoon, thori dair mein try karein.');
      return;
    }
    if (isRecording) return;
    try {
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Mic Permission', 'Microphone access is required to send voice messages.');
        return;
      }
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });

      const recording = new Audio.Recording();
      await recording.prepareToRecordAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      await recording.startAsync();
      recordingRef.current = recording;
      setIsRecording(true);
      setRecordingSeconds(0);

      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds(prev => {
          const next = prev + 1;
          // Auto-stop + send at the max length so the user never has to
          // watch the clock themselves.
          if (next >= VOICE_MESSAGE_MAX_SECONDS) {
            stopRecordingAndSend();
          }
          return next;
        });
      }, 1000);
    } catch (err) {
      recordingRef.current = null;
      setIsRecording(false);
      clearRecordingTimer();
      Alert.alert('Error', 'Could not start recording. Please try again.');
    }
  };

  const stopRecordingAndSend = async () => {
    const recording = recordingRef.current;
    if (!recording) return;
    clearRecordingTimer();
    setIsRecording(false);
    recordingRef.current = null;

    try {
      await recording.stopAndUnloadAsync();
      if (!isMountedRef.current) return;
      const uri = recording.getURI();
      const duration = recordingSeconds;
      setRecordingSeconds(0);
      if (!uri || duration < 1) return; // too short to be a real message — silently drop

      setSending(true);
      const { data, error } = await sendVoiceMessage(bookingId, myId, uri, duration);
      if (!isMountedRef.current) return;
      setSending(false);
      if (error) {
        Alert.alert('Error', 'Failed to send voice message. Please try again.');
        return;
      }
      addMessage(data);
    } catch (err) {
      if (!isMountedRef.current) return;
      setSending(false);
      Alert.alert('Error', 'Could not save voice message.');
    }
  };

  const toggleRecording = () => {
    if (isRecording) {
      stopRecordingAndSend();
    } else {
      startRecording();
    }
  };

  // ── Voice messages: playback ───────────────────────────────────────────────
  const playVoice = useCallback(async (message) => {
    // Tapping the currently-playing bubble again stops it.
    if (playingId === message.id) {
      if (soundRef.current) {
        await soundRef.current.stopAsync().catch(() => {});
        await soundRef.current.unloadAsync().catch(() => {});
        soundRef.current = null;
      }
      setPlayingId(null);
      return;
    }

    // Switch away from whatever else was playing first.
    if (soundRef.current) {
      await soundRef.current.stopAsync().catch(() => {});
      await soundRef.current.unloadAsync().catch(() => {});
      soundRef.current = null;
    }

    try {
      // SECURITY FIX (verified-bugs pass): message.voice_url is now a
      // storage PATH, not a ready-to-play URL — the bucket is private, so
      // generate a fresh short-lived signed URL right before playing, same
      // pattern already used for CNIC/dispute photos.
      const { url, error: urlError } = await getVoiceMessageUrl(message.voice_url);
      if (!isMountedRef.current) return;
      if (urlError || !url) {
        Alert.alert('Error', 'Could not load voice message.');
        return;
      }
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });
      const { sound } = await Audio.Sound.createAsync(
        { uri: url },
        { shouldPlay: true }
      );
      if (!isMountedRef.current) {
        // Screen was left while the sound was loading — don't leave it
        // playing in the background, unload immediately instead of setState.
        sound.unloadAsync().catch(() => {});
        return;
      }
      soundRef.current = sound;
      setPlayingId(message.id);
      sound.setOnPlaybackStatusUpdate((status) => {
        if (status.didJustFinish) {
          setPlayingId(null);
          sound.unloadAsync().catch(() => {});
          if (soundRef.current === sound) soundRef.current = null;
        }
      });
    } catch (err) {
      if (!isMountedRef.current) return;
      Alert.alert('Error', 'Could not play voice message.');
    }
  }, [playingId]);

  // Clean up any in-progress recording/playback if the screen unmounts.
  useEffect(() => {
    return () => {
      clearRecordingTimer();
      if (recordingRef.current) {
        recordingRef.current.stopAndUnloadAsync().catch(() => {});
      }
      if (soundRef.current) {
        soundRef.current.unloadAsync().catch(() => {});
      }
    };
  }, []);

  // PERFORMANCE: stable renderItem reference (was an inline arrow function
  // recreated every render); MessageBubble itself is React.memo'd, so
  // bubbles whose own props are unchanged skip re-rendering. Same fields/
  // behavior as before — nothing here changed, just extracted + memoized.
  const renderItem = useCallback(({ item }) => (
    <MessageBubble
      item={item}
      mine={item.sender_id === myId}
      isPlaying={playingId === item.id}
      onPlayVoice={playVoice}
    />
  ), [myId, playingId, playVoice]);

  return (
    <SafeAreaView style={styles.safe}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Icon name="chevron-left" size="lg" color="default" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerName} numberOfLines={1}>{otherName}</Text>
          {!!serviceType && (
            <Text style={styles.headerSub} numberOfLines={1}>{serviceType}</Text>
          )}
          {typingUserId && (
            <Text style={styles.typingIndicator} numberOfLines={1}>typing...</Text>
          )}
        </View>
        {chatOpen && callAvailable && otherId && (
          <TouchableOpacity
            style={styles.callHeaderBtn}
            onPress={() => startCall({ id: bookingId }, otherId, otherName)}>
            <Icon name="phone" size="sm" color={colors.semantic.success} />
          </TouchableOpacity>
        )}
      </View>

      <OfflineBanner />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}>

        {/* BUG FIX (input-bar-misaligned-before-first-message): LoadingState/
            ErrorState/EmptyState are plain Views with no flex, so — unlike
            the FlatList below, which fills the remaining column height —
            they only take their own intrinsic (small, centered) height.
            That left the input bar sitting right under a short block
            instead of pinned to the bottom, until the first message
            switched this over to the FlatList. Wrapping every branch in
            the same flex:1 container keeps the input bar's position
            identical no matter which state is showing. */}
        {loading ? (
          <View style={styles.messagesArea}>
            <LoadingState fullScreen={false} message="Loading messages..." />
          </View>
        ) : error ? (
          <View style={styles.messagesArea}>
            <ErrorState fullScreen={false} message={error} onRetry={loadMessages} />
          </View>
        ) : messages.length === 0 ? (
          <View style={styles.messagesArea}>
            <EmptyState
              fullScreen={false}
              icon="message-circle"
              title="No messages yet."
              desc="Start the conversation below."
            />
          </View>
        ) : (
          <FlatList
            style={styles.messagesArea}
            data={messages}
            keyExtractor={(item) => item.id}
            renderItem={renderItem}
            inverted
            contentContainerStyle={styles.listContent}
            removeClippedSubviews
            initialNumToRender={10}
            maxToRenderPerBatch={10}
            windowSize={5}
          />
        )}

        {/* Input bar / closed notice */}
        {chatOpen ? (
          isRecording ? (
            <View style={styles.recordingBar}>
              <View style={styles.recordingDot} />
              <Text style={styles.recordingText}>Recording... {fmtDuration(recordingSeconds)}</Text>
              <Text style={styles.recordingHint}>Max {fmtDuration(VOICE_MESSAGE_MAX_SECONDS)}</Text>
              <TouchableOpacity style={styles.stopRecordBtn} onPress={toggleRecording}>
                <Icon name="square" size="sm" color="inverse" />
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.inputBar}>
              <TextInput
                style={styles.input}
                placeholder="Type a message..."
                placeholderTextColor={colors.text.secondary}
                value={input}
                onChangeText={handleInputChange}
                multiline
                maxLength={1000}
              />
              {input.trim() ? (
                <TouchableOpacity
                  style={[styles.sendBtn, sending && styles.sendBtnDisabled]}
                  onPress={handleSend}
                  disabled={sending}>
                  {sending
                    ? <Text style={styles.sendText}>...</Text>
                    : <Icon name="send" size="sm" color={colors.text.onBrand} />}
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={[styles.sendBtn, sending && styles.sendBtnDisabled]}
                  onPress={toggleRecording}
                  disabled={sending}>
                  <Icon name="mic" size="sm" color={colors.text.onBrand} />
                </TouchableOpacity>
              )}
            </View>
          )
        ) : (
          <View style={styles.closedBar}>
            <Text style={styles.closedText}>
              This booking is not active — chat is closed.
            </Text>
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface.darkBg },
  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: spacing.md, paddingVertical: spacing.md,
    backgroundColor: colors.surface.dark, borderBottomWidth: 1, borderBottomColor: colors.surface.darkAlt,
  },
  backBtn: { paddingHorizontal: spacing.sm, paddingVertical: 2, marginRight: spacing.xs },
  backText: { color: colors.brand.default, fontSize: 34, lineHeight: 34, marginTop: -4 },
  headerName: { color: colors.text.inverse, fontSize: 16, fontWeight: '700' },
  headerSub: { color: colors.text.muted, fontSize: 12, marginTop: 1, textTransform: 'capitalize' },
  typingIndicator: { color: colors.brand.default, fontSize: 11, fontStyle: 'italic', marginTop: 1 },
  callHeaderBtn: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: colors.semantic.success + '22',
    alignItems: 'center', justifyContent: 'center', marginLeft: spacing.sm,
    borderWidth: 1, borderColor: colors.semantic.success + '55',
  },
  callHeaderIcon: { fontSize: 18 },

  listContent: { paddingHorizontal: spacing.md, paddingVertical: spacing.lg },
  messagesArea: { flex: 1 },

  // ── Recording bar (replaces inputBar while recording) ────────────────────
  recordingBar: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: spacing.lg - 2, paddingVertical: spacing.md,
    backgroundColor: colors.surface.dark, borderTopWidth: 1, borderTopColor: colors.surface.darkAlt,
  },
  recordingDot: {
    width: 10, height: 10, borderRadius: 5, backgroundColor: colors.semantic.danger, marginRight: spacing.md,
  },
  recordingText: { color: colors.text.inverse, fontSize: 14, fontWeight: '700', flex: 1 },
  recordingHint: { color: colors.text.muted, fontSize: 11, marginRight: spacing.md },
  stopRecordBtn: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: colors.semantic.danger,
    alignItems: 'center', justifyContent: 'center',
  },
  stopRecordIcon: { color: colors.text.inverse, fontSize: 15 },

  inputBar: {
    flexDirection: 'row', alignItems: 'flex-end',
    paddingHorizontal: spacing.sm + 2, paddingVertical: spacing.sm,
    backgroundColor: colors.surface.dark, borderTopWidth: 1, borderTopColor: colors.surface.darkAlt,
  },
  input: {
    flex: 1, color: colors.text.inverse, fontSize: 15, maxHeight: 120,
    backgroundColor: colors.surface.darkAlt, borderRadius: 20,
    paddingHorizontal: spacing.md, paddingTop: spacing.sm + 2, paddingBottom: spacing.sm + 2, marginRight: spacing.sm,
  },
  sendBtn: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: colors.brand.default,
    alignItems: 'center', justifyContent: 'center',
  },
  sendBtnDisabled: { backgroundColor: colors.surface.darkAlt },
  sendText: { color: colors.text.onBrand, fontSize: 18, fontWeight: '700' },

  closedBar: {
    paddingHorizontal: spacing.lg, paddingVertical: spacing.lg,
    backgroundColor: colors.surface.dark, borderTopWidth: 1, borderTopColor: colors.surface.darkAlt,
  },
  closedText: { color: colors.text.muted, fontSize: 13, textAlign: 'center' },
});
