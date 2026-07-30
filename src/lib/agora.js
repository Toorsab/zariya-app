import { supabase } from './supabase';
import { logSupabaseError } from '../utils/errors';

// Agora needs a 32-bit unsigned integer UID (1 .. 2^32-1). We generate a
// random one per join; the same uid is sent to the token server and to
// engine.joinChannel so they match.
export function makeAgoraUid() {
  return Math.floor(Math.random() * 1000000) + 1;
}

// Fetch a short-lived RTC token from our edge function for a given channel/uid.
// Returns { appId, token, channel, uid } or { error }.
export async function fetchAgoraToken(channel, uid) {
  try {
    const { data, error } = await supabase.functions.invoke('agora-token', {
      body: { channel: String(channel), uid },
    });
    if (error) {
      logSupabaseError({ message: error.message }, 'fetchAgoraToken');
      return { error };
    }
    if (!data?.token || !data?.appId) {
      return { error: { message: 'Invalid token response' } };
    }
    return { appId: data.appId, token: data.token, channel: data.channel, uid: data.uid };
  } catch (e) {
    logSupabaseError({ message: e?.message }, 'fetchAgoraToken exception');
    return { error: { message: e?.message || 'token fetch failed' } };
  }
}
