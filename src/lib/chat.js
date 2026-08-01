import { supabase } from './supabase';
import { logSupabaseError } from '../utils/errors';

// Debounce delay for typing indicator (ms)
export const TYPING_DEBOUNCE_MS = 2000;
// How long a typing indicator stays valid after last keystroke (ms)
export const TYPING_TTL_MS = 10000;

// Booking statuses during which chat is open. Chat is available once a worker
// has accepted and until the job is completed or cancelled. (Kept in one place
// so screens and any future logic agree on when the chat button shows.)
export const CHAT_ACTIVE_STATUSES = ['accepted', 'on_the_way', 'arrived', 'in_progress'];

export function isChatActive(status) {
  return CHAT_ACTIVE_STATUSES.includes(status);
}

// Fetch all messages for a booking in chronological order.
export async function fetchMessages(bookingId) {
  const { data, error } = await supabase
    .from('messages')
    .select('id, booking_id, sender_id, text, message_type, voice_url, voice_duration_seconds, created_at, read_at')
    .eq('booking_id', bookingId)
    .order('created_at', { ascending: true });

  if (error) {
    logSupabaseError(error, 'fetchMessages');
    return { data: [], error };
  }
  return { data: data || [], error: null };
}

// Send a text message. Returns the inserted row (optimistic UIs can reconcile
// by id to avoid duplicates when the realtime echo arrives).
export async function sendMessage(bookingId, senderId, text) {
  const clean = (text || '').trim();
  if (!clean) return { data: null, error: { message: 'empty message' } };

  const { data, error } = await supabase
    .from('messages')
    .insert({ booking_id: bookingId, sender_id: senderId, text: clean, message_type: 'text' })
    .select('id, booking_id, sender_id, text, message_type, voice_url, voice_duration_seconds, created_at, read_at')
    .single();

  if (error) {
    logSupabaseError(error, 'sendMessage');
    return { data: null, error };
  }
  return { data, error: null };
}

// ── Voice messages ──────────────────────────────────────────────────────────
// Max recording length, enforced client-side (ChatScreen auto-stops at this
// point) — keeps storage cost predictable.
export const VOICE_MESSAGE_MAX_SECONDS = 120;

// Uploads a recorded voice note (local file uri from expo-av) to the public
// `chat-voice-notes` bucket, then inserts the message row pointing at it.
// Uses ArrayBuffer (not Blob) for the upload — same pattern as CNIC/photo
// uploads elsewhere in the app, more reliable on Android.
export async function sendVoiceMessage(bookingId, senderId, localUri, durationSeconds) {
  try {
    const response = await fetch(localUri);
    const arrayBuffer = await response.arrayBuffer();
    const path = `${bookingId}/${senderId}_${Date.now()}.m4a`;

    const { error: uploadError } = await supabase.storage
      .from('chat-voice-notes')
      .upload(path, arrayBuffer, { contentType: 'audio/m4a', upsert: false });

    if (uploadError) {
      logSupabaseError(uploadError, 'sendVoiceMessage: upload');
      return { data: null, error: uploadError };
    }

    // SECURITY FIX (verified-bugs pass): bucket is now private (was public —
    // a booking_id, used in the storage path, isn't treated as a secret
    // elsewhere in this app, e.g. it's also the Agora call channel name, so
    // a public bucket meant anyone who obtained one could listen to that
    // booking's voice messages). Store just the PATH here, not a URL — the
    // actual playable URL is generated fresh as a short-lived signed URL at
    // playback time in ChatScreen.js, same pattern already used for CNIC/
    // dispute photos.
    const clampedDuration = Math.max(1, Math.min(VOICE_MESSAGE_MAX_SECONDS, Math.round(durationSeconds || 0)));

    const { data, error } = await supabase
      .from('messages')
      .insert({
        booking_id: bookingId,
        sender_id: senderId,
        message_type: 'voice',
        voice_url: path,
        voice_duration_seconds: clampedDuration,
      })
      .select('id, booking_id, sender_id, text, message_type, voice_url, voice_duration_seconds, created_at, read_at')
      .single();

    if (error) {
      logSupabaseError(error, 'sendVoiceMessage: insert');
      return { data: null, error };
    }
    return { data, error: null };
  } catch (err) {
    logSupabaseError({ message: err?.message || 'Voice message upload failed' }, 'sendVoiceMessage');
    return { data: null, error: { message: err?.message || 'Voice message upload failed' } };
  }
}

// Generates a short-lived signed URL for a voice note's storage path.
// Bucket is private (see sendVoiceMessage above) — every playback needs a
// fresh signed URL rather than a stored one, same as CNIC/dispute photos.
export async function getVoiceMessageUrl(path) {
  try {
    const { data, error } = await supabase.storage
      .from('chat-voice-notes')
      .createSignedUrl(path, 60 * 60); // 1 hour — plenty for one playback session
    if (error) {
      logSupabaseError(error, 'getVoiceMessageUrl');
      return { url: null, error };
    }
    return { url: data.signedUrl, error: null };
  } catch (err) {
    logSupabaseError({ message: err?.message || 'Signed URL fetch failed' }, 'getVoiceMessageUrl');
    return { url: null, error: { message: err?.message || 'Signed URL fetch failed' } };
  }
}

// Mark the OTHER party's unread messages in this booking as read.
export async function markMessagesRead(bookingId, myId) {
  const { error } = await supabase
    .from('messages')
    .update({ read_at: new Date().toISOString() })
    .eq('booking_id', bookingId)
    .neq('sender_id', myId)
    .is('read_at', null);

  if (error) {
    // Non-fatal — read receipts are best-effort.
    logSupabaseError(error, 'markMessagesRead');
    return { error };
  }
  return { error: null };
}

// Count unread messages (sent by the other party) for a single booking.
export async function getUnreadCount(bookingId, myId) {
  const { count, error } = await supabase
    .from('messages')
    .select('id', { count: 'exact', head: true })
    .eq('booking_id', bookingId)
    .neq('sender_id', myId)
    .is('read_at', null);

  if (error) {
    logSupabaseError(error, 'getUnreadCount');
    return { count: 0, error };
  }
  return { count: count || 0, error: null };
}

// Count unread messages across many bookings at once (for list badges).
// Returns a map: { [bookingId]: unreadCount }.
export async function getUnreadCounts(bookingIds, myId) {
  if (!bookingIds || bookingIds.length === 0) return { counts: {}, error: null };

  const { data, error } = await supabase
    .from('messages')
    .select('booking_id')
    .in('booking_id', bookingIds)
    .neq('sender_id', myId)
    .is('read_at', null);

  if (error) {
    logSupabaseError(error, 'getUnreadCounts');
    return { counts: {}, error };
  }

  const counts = {};
  (data || []).forEach(row => {
    counts[row.booking_id] = (counts[row.booking_id] || 0) + 1;
  });
  return { counts, error: null };
}

// ─── Typing indicators ─────────────────────────────────────────────────────────
// Upsert (insert or update timestamp) a typing indicator for the current user.
// Call on input change (debounced). Returns the upserted row.
export async function startTyping(bookingId, userId) {
  const { data, error } = await supabase
    .from('typing_indicators')
    .upsert({ booking_id: bookingId, user_id: userId, started_at: new Date().toISOString() }, { onConflict: 'booking_id,user_id' })
    .select('booking_id, user_id, started_at')
    .single();

  if (error) {
    logSupabaseError(error, 'startTyping');
    return { data: null, error };
  }
  return { data, error: null };
}

// Delete the current user's typing indicator for a booking.
// Call when user stops typing (after debounce) or leaves the chat.
export async function stopTyping(bookingId, userId) {
  const { error } = await supabase
    .from('typing_indicators')
    .delete()
    .eq('booking_id', bookingId)
    .eq('user_id', userId);

  if (error) {
    logSupabaseError(error, 'stopTyping');
    return { error };
  }
  return { error: null };
}

// Subscribe to typing indicators for a booking.
// Returns a cleanup function to unsubscribe.
// Callback receives: { userId, startedAt, isTyping } where isTyping=true on insert/update, false on delete.
export function subscribeToTyping(bookingId, myId, onTypingChange) {
  const channel = supabase
    .channel('booking-typing-' + bookingId)
    .on(
      'postgres_changes',
      {
        event: '*', // INSERT, UPDATE, DELETE
        schema: 'public',
        table: 'typing_indicators',
        filter: `booking_id=eq.${bookingId}`,
      },
      (payload) => {
        const isDelete = payload.eventType === 'DELETE';
        const userId = payload.new?.user_id ?? payload.old?.user_id;
        if (!userId || userId === myId) return; // ignore own typing
        const startedAt = payload.new?.started_at ?? payload.old?.started_at;
        onTypingChange({ userId, startedAt, isTyping: !isDelete });
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}
