import React, {
  createContext, useContext, useEffect, useRef, useState, useCallback,
} from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import { Audio } from 'expo-av';
import * as Haptics from 'expo-haptics';
import { supabase } from '../lib/supabase';
import { useAuth } from '.';
import { fetchAgoraToken, makeAgoraUid } from '../lib/agora';
import { logSupabaseError } from '../utils/errors';
import CallOverlay from '../components/CallOverlay';

// Load the native Agora module defensively. If the app is running an old build
// that doesn't include react-native-agora yet, this stays null and calling is
// simply unavailable (the rest of the app — chat included — still works).
let Agora = null;
try {
  // eslint-disable-next-line global-require
  Agora = require('react-native-agora');
} catch (_) {
  Agora = null;
}

const RING_TIMEOUT_MS = 30000; // auto-give-up if unanswered

const CallContext = createContext({ startCall: () => {}, callAvailable: false });
export const useCall = () => useContext(CallContext);

// FEATURE (call haptics + ringtone): previously an incoming call only
// changed what was on screen — silent and still, easy to miss if the phone
// isn't in hand. `assets/sounds/incoming-call.mp3` is a short synthesized
// two-tone ring (no licensing concerns — generated, not a real ringtone
// recording) that loops for as long as the call stays in the 'incoming'
// phase, paired with a repeating haptic pulse so a worker/customer notices
// the call even with the phone face-down or in a pocket.
const RINGTONE_ASSET = require('../../assets/sounds/incoming-call.mp3');

async function ensureMicPermission() {
  if (Platform.OS !== 'android') return true;
  try {
    const granted = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      {
        title: 'Microphone',
        message: 'Call ke liye microphone ki ijazat chahiye.',
        buttonPositive: 'OK',
      }
    );
    return granted === PermissionsAndroid.RESULTS.GRANTED;
  } catch (_) {
    return false;
  }
}

export function CallProvider({ children }) {
  const { profile } = useAuth();
  const myId = profile?.id;

  // call: { id, booking_id, channel, otherName, role: 'caller'|'callee' }
  const [call, setCall] = useState(null);
  const [phase, setPhase] = useState('idle'); // idle | outgoing | incoming | active
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(true);
  const [seconds, setSeconds] = useState(0);

  // BUG FIX: joinChannel (and the global incoming-call listener effect) are
  // memoized with dependency arrays that never change per-call, so their
  // captured `endCall` closure is frozen from whenever they were first
  // created — reading a stale `call` (often still null). That meant the
  // `calls` row never got marked 'ended'/'missed' when onUserOffline fired
  // or a ring timed out — call history silently broke while the local UI
  // reset fine (resetCall doesn't depend on `call`). Fix: keep a ref in
  // sync with `call` and have endCall read from the ref, not the closed-over
  // state — refs are mutable and shared across every closure regardless of
  // which render created them, so even a stale endCall reference now reads
  // the CURRENT call correctly when it actually runs.
  const callRef = useRef(null);
  useEffect(() => { callRef.current = call; }, [call]);

  const engineRef = useRef(null);
  const handlerRef = useRef(null);
  const callChannelRef = useRef(null);   // realtime channel for THIS call row
  const incomingChannelRef = useRef(null); // global incoming listener
  const ringTimerRef = useRef(null);
  const durTimerRef = useRef(null);
  const dropGraceTimerRef = useRef(null); // grace period before treating an Agora "offline" as a real hangup
  const ringtoneSoundRef = useRef(null);
  const ringHapticIntervalRef = useRef(null);

  const callAvailable = !!Agora;

  // ---- Ringtone + haptics (incoming call) -----------------------------------
  const stopRingtoneAndHaptics = useCallback(async () => {
    if (ringHapticIntervalRef.current) {
      clearInterval(ringHapticIntervalRef.current);
      ringHapticIntervalRef.current = null;
    }
    const sound = ringtoneSoundRef.current;
    ringtoneSoundRef.current = null;
    if (sound) {
      try { await sound.stopAsync(); } catch (_) {}
      try { await sound.unloadAsync(); } catch (_) {}
    }
  }, []);

  const startRingtoneAndHaptics = useCallback(async () => {
    // Guard against double-start (e.g. a re-render firing this twice) —
    // stop whatever's already playing first.
    await stopRingtoneAndHaptics();
    try {
      // allowsRecordingIOS stays false here — this only plays the ring,
      // doesn't touch the mic (that happens later in joinChannel once the
      // call is actually accepted).
      await Audio.setAudioModeAsync({ playsInSilentModeIOS: true });
      const { sound } = await Audio.Sound.createAsync(RINGTONE_ASSET, { isLooping: true, volume: 1.0 });
      ringtoneSoundRef.current = sound;
      await sound.playAsync();
    } catch (e) {
      logSupabaseError({ message: e?.message }, 'Ringtone playback');
    }
    // Repeating haptic pulse alongside the audio ring — fires roughly on
    // each ring cycle so it reads as one coordinated "someone is calling"
    // signal rather than two unrelated effects.
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    ringHapticIntervalRef.current = setInterval(() => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    }, 2600);
  }, [stopRingtoneAndHaptics]);

  // ---- Engine lifecycle -----------------------------------------------------
  const getEngine = useCallback((appId) => {
    if (!Agora) return null;
    if (engineRef.current) return engineRef.current;
    try {
      const engine = Agora.createAgoraRtcEngine();
      engine.initialize({ appId });
      engine.enableAudio();
      engine.setChannelProfile(Agora.ChannelProfileType.ChannelProfileCommunication);
      engine.setClientRole(Agora.ClientRoleType.ClientRoleBroadcaster);
      engineRef.current = engine;
      return engine;
    } catch (e) {
      logSupabaseError({ message: e?.message }, 'Agora engine init');
      return null;
    }
  }, []);

  const teardownEngine = useCallback(() => {
    const engine = engineRef.current;
    if (engine) {
      try { engine.leaveChannel(); } catch (_) {}
      try { if (handlerRef.current) engine.unregisterEventHandler(handlerRef.current); } catch (_) {}
      try { engine.release(); } catch (_) {}
    }
    engineRef.current = null;
    handlerRef.current = null;
  }, []);

  const clearTimers = useCallback(() => {
    if (ringTimerRef.current) { clearTimeout(ringTimerRef.current); ringTimerRef.current = null; }
    if (durTimerRef.current) { clearInterval(durTimerRef.current); durTimerRef.current = null; }
    if (dropGraceTimerRef.current) { clearTimeout(dropGraceTimerRef.current); dropGraceTimerRef.current = null; }
  }, []);

  // Fully reset local call state + engine + this-call realtime channel.
  const resetCall = useCallback(() => {
    clearTimers();
    teardownEngine();
    stopRingtoneAndHaptics();
    if (callChannelRef.current) {
      try { supabase.removeChannel(callChannelRef.current); } catch (_) {}
      callChannelRef.current = null;
    }
    setCall(null);
    setPhase('idle');
    setMuted(false);
    setSpeaker(true);
    setSeconds(0);
  }, [clearTimers, teardownEngine, stopRingtoneAndHaptics]);

  // Join the Agora audio channel for the given call.
  const joinChannel = useCallback(async (channel) => {
    const ok = await ensureMicPermission();
    if (!ok) { logSupabaseError({ message: 'mic denied' }, 'Agora join'); return false; }

    const uid = makeAgoraUid();
    const { appId, token, error } = await fetchAgoraToken(channel, uid);
    if (error || !appId || !token) return false;

    const engine = getEngine(appId);
    if (!engine) return false;

    const handler = {
      onUserJoined: () => {
        // Remote party is now in the channel (or rejoined after a drop) —
        // cancel any pending grace-period hangup and mark the call live.
        if (dropGraceTimerRef.current) { clearTimeout(dropGraceTimerRef.current); dropGraceTimerRef.current = null; }
        setPhase('active');
        if (!durTimerRef.current) {
          durTimerRef.current = setInterval(() => setSeconds(s => s + 1), 1000);
        }
      },
      // BUG FIX (call-drops-on-its-own): this used to end the call on
      // *every* onUserOffline event, treating a momentary network blip on
      // the other party's phone (Agora's "Dropped" reason — very common on
      // Pakistani mobile networks switching towers/going through a
      // dead spot) exactly the same as a deliberate hangup ("Quit"). That
      // silently killed calls that would otherwise have auto-reconnected.
      // Now: only reason 0 (Quit — the SDK's own signal that the user left
      // on purpose) ends the call immediately. Any other reason (1 =
      // Dropped, 2 = BecomeAudience, or an unrecognized value) gets an
      // 8s grace period for onUserJoined to fire again before we give up —
      // long enough to ride out a brief signal loss without leaving a live
      // call hanging forever if they're really gone.
      onUserOffline: (_connection, _remoteUid, reason) => {
        if (dropGraceTimerRef.current) { clearTimeout(dropGraceTimerRef.current); dropGraceTimerRef.current = null; }
        if (reason === 0) {
          endCall('ended');
          return;
        }
        dropGraceTimerRef.current = setTimeout(() => {
          dropGraceTimerRef.current = null;
          endCall('ended');
        }, 8000);
      },
      onError: (err) => logSupabaseError({ message: `Agora error ${err}` }, 'Agora'),
    };
    handlerRef.current = handler;
    try {
      engine.registerEventHandler(handler);
      engine.setEnableSpeakerphone(true);
      engine.joinChannel(token, String(channel), uid, {});
      return true;
    } catch (e) {
      logSupabaseError({ message: e?.message }, 'Agora joinChannel');
      return false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [getEngine]);

  // ---- Signaling: caller side -----------------------------------------------
  const startCall = useCallback(async (booking, calleeId, otherName) => {
    if (!Agora) { logSupabaseError({ message: 'agora module missing' }, 'startCall'); return; }
    if (!myId || !booking?.id || !calleeId || phase !== 'idle') return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});

    const channel = booking.id;
    const { data, error } = await supabase
      .from('calls')
      .insert({
        booking_id: booking.id,
        caller_id: myId,
        callee_id: calleeId,
        channel,
        status: 'ringing',
      })
      .select('*')
      .single();
    if (error || !data) { logSupabaseError(error, 'startCall insert'); return; }

    setCall({ id: data.id, booking_id: booking.id, channel, otherName: otherName || 'User', role: 'caller' });
    setPhase('outgoing');
    subscribeToCall(data.id);

    // BUG FIX: this was previously fire-and-forget — if mic permission was
    // denied or the Agora token fetch failed, joinChannel silently returned
    // false and the UI stayed on 'outgoing' as if everything was fine, with
    // no actual audio channel joined. Now we await it and bail out cleanly
    // (marking the just-inserted calls row as 'ended' and resetting local
    // state) if it fails, instead of masking the failure.
    const joined = await joinChannel(channel);
    if (!joined) {
      logSupabaseError({ message: 'joinChannel failed in startCall' }, 'startCall');
      endCall('ended');
      return;
    }

    // Give up if not answered.
    ringTimerRef.current = setTimeout(() => {
      endCall('missed');
    }, RING_TIMEOUT_MS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myId, phase, joinChannel]);

  // ---- Signaling: callee side -----------------------------------------------
  const acceptIncoming = useCallback(async () => {
    if (!call?.id) return;
    if (ringTimerRef.current) { clearTimeout(ringTimerRef.current); ringTimerRef.current = null; }
    stopRingtoneAndHaptics();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    await supabase.from('calls').update({ status: 'accepted' }).eq('id', call.id);
    setPhase('active'); // will also flip on onUserJoined
    // BUG FIX: same fire-and-forget issue as startCall — await this and
    // bail out (instead of leaving the UI stuck showing "active" with no
    // real audio) if the join actually failed.
    const joined = await joinChannel(call.channel);
    if (!joined) {
      logSupabaseError({ message: 'joinChannel failed in acceptIncoming' }, 'acceptIncoming');
      endCall('ended');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [call, joinChannel, stopRingtoneAndHaptics]);

  const declineIncoming = useCallback(async () => {
    stopRingtoneAndHaptics();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    if (!call?.id) { resetCall(); return; }
    await supabase.from('calls')
      .update({ status: 'declined', ended_at: new Date().toISOString() })
      .eq('id', call.id);
    resetCall();
  }, [call, resetCall, stopRingtoneAndHaptics]);

  // End / cancel an active or outgoing call (either party).
  // Reads callRef.current (not the closed-over `call`) so this works
  // correctly even when invoked from a stale closure — see callRef comment
  // above for why that matters.
  const endCall = useCallback(async (finalStatus = 'ended') => {
    const cur = callRef.current;
    if (cur?.id) {
      await supabase.from('calls')
        .update({ status: finalStatus, ended_at: new Date().toISOString() })
        .eq('id', cur.id)
        .neq('status', 'ended');
    }
    resetCall();
  }, [resetCall]);

  // Subscribe to updates on a specific call row (accept/decline/end).
  const subscribeToCall = useCallback((callId) => {
    if (callChannelRef.current) { try { supabase.removeChannel(callChannelRef.current); } catch (_) {} }
    const ch = supabase
      .channel('call-' + callId)
      .on('postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'calls', filter: `id=eq.${callId}` },
        (payload) => {
          const st = payload.new?.status;
          if (st === 'declined' || st === 'ended' || st === 'missed') {
            resetCall();
          }
          // 'accepted' handled by onUserJoined when the callee actually joins.
        }
      )
      .subscribe();
    callChannelRef.current = ch;
  }, [resetCall]);

  // Duration string mm:ss
  const durText = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

  // ---- Global incoming-call listener ---------------------------------------
  useEffect(() => {
    if (!myId || !Agora) return;
    const ch = supabase
      .channel('incoming-calls-' + myId)
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'calls', filter: `callee_id=eq.${myId}` },
        (payload) => {
          const row = payload.new;
          if (row?.status !== 'ringing') return;
          // Ignore if already in a call.
          setPhase(prev => {
            if (prev !== 'idle') return prev;
            setCall({
              id: row.id, booking_id: row.booking_id, channel: row.channel,
              otherName: 'Customer/Worker', role: 'callee',
            });
            // Start the ring + haptic pulse the moment a real incoming
            // call is detected (not just when the overlay renders) —
            // see the RINGTONE_ASSET comment near the top of this file.
            startRingtoneAndHaptics();
            // Auto-miss after timeout if not answered.
            if (ringTimerRef.current) clearTimeout(ringTimerRef.current);
            ringTimerRef.current = setTimeout(() => { endCall('missed'); }, RING_TIMEOUT_MS);
            subscribeToCall(row.id);
            return 'incoming';
          });
        }
      )
      .subscribe();
    incomingChannelRef.current = ch;
    return () => {
      if (incomingChannelRef.current) { try { supabase.removeChannel(incomingChannelRef.current); } catch (_) {} }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myId]);

  // Cleanup everything on unmount.
  useEffect(() => resetCall, [resetCall]);

  const toggleMute = () => {
    const engine = engineRef.current;
    const next = !muted;
    setMuted(next);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    try { engine?.muteLocalAudioStream(next); } catch (_) {}
  };
  const toggleSpeaker = () => {
    const engine = engineRef.current;
    const next = !speaker;
    setSpeaker(next);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    try { engine?.setEnableSpeakerphone(next); } catch (_) {}
  };

  const showOverlay = phase !== 'idle';

  return (
    <CallContext.Provider value={{ startCall, callAvailable }}>
      {children}

      <CallOverlay
        visible={showOverlay}
        phase={phase}
        otherName={call?.otherName}
        durationText={durText}
        muted={muted}
        speaker={speaker}
        onDecline={declineIncoming}
        onAccept={acceptIncoming}
        onToggleMute={toggleMute}
        onToggleSpeaker={toggleSpeaker}
        onEnd={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
          endCall('ended');
        }}
      />
    </CallContext.Provider>
  );
}
