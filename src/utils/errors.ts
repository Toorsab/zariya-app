import { Alert } from 'react-native';
import { logger } from './logger';

type ErrorPattern = [RegExp, string];

// SECURITY HARDENING: raw backend error text (Postgres constraint names,
// RLS policy details, internal column names, stack-trace-ish messages) was
// being shown directly to users via Alert.alert(error.message). This maps
// the common, genuinely-useful Supabase Auth messages to friendly copy
// (so login/signup failures don't get LESS clear), and falls back to one
// generic message for anything else — so unexpected backend/DB error
// internals never reach the screen.
const KNOWN_MESSAGE_MAP: ErrorPattern[] = [
  [/invalid login credentials/i, 'Email/phone ya password ghalat hai.'],
  [/email not confirmed/i, 'Pehle apna email confirm karein.'],
  [/user already registered/i, 'Yeh account pehle se maujood hai.'],
  [/already registered/i, 'Yeh account pehle se maujood hai.'],
  [/password should be at least/i, 'Password kam az kam 8 characters ka hona chahiye.'],
  [/rate limit/i, 'Thori dair mein dobara koshish karein.'],
  [/token has expired|invalid refresh token|invalid.*token/i, 'Session khatam ho gaya, dobara login karein.'],
  [/network request failed|failed to fetch/i, 'Internet connection check karein.'],
];

const GENERIC_FALLBACK = 'Kuch masla ho gaya, dobara koshish karein.';

interface SupabaseError {
  message?: string;
  code?: string;
}

export function getUserFriendlyMessage(error: { message?: string } | null | undefined): string {
  const raw = error?.message;
  if (!raw) return GENERIC_FALLBACK;
  for (const [pattern, friendly] of KNOWN_MESSAGE_MAP) {
    if (pattern.test(raw)) return friendly;
  }
  return GENERIC_FALLBACK;
}

/**
 * Centralized handler for Supabase response errors.
 * Call this right after every Supabase request that returns { data, error }.
 *
 * Usage:
 *   const { data, error } = await supabase.from('bookings').select('*');
 *   if (handleSupabaseError(error, 'Loading bookings')) return;
 *
 * Returns true if there was an error (so callers can early-return),
 * false if there was no error.
 */
export function handleSupabaseError(
  error: SupabaseError | null | undefined,
  context?: string
): boolean {
  if (!error) return false;

  // Always log the FULL raw error for debugging, with context of what
  // failed — sanitization below only affects what the user sees in the Alert.
  logger.error(`[Supabase Error]${context ? ' ' + context + ':' : ''}`, error);

  Alert.alert('Error', getUserFriendlyMessage(error));

  return true;
}

/**
 * Same as handleSupabaseError but silent (no Alert) — logs only.
 * Useful for background/non-critical operations (e.g. push token registration)
 * where surfacing an alert to the user would be noisy or confusing.
 */
export function logSupabaseError(
  error: SupabaseError | null | undefined,
  context?: string
): boolean {
  if (!error) return false;
  logger.error(`[Supabase Error - silent]${context ? ' ' + context + ':' : ''}`, error);
  return true;
}

/**
 * Wraps an async Supabase call, returning a consistent { data, error } shape
 * even if the call throws (e.g. network failure before Supabase responds).
 * Use this around calls that aren't already in a try/catch.
 */
export async function safeSupabaseCall<T>(
  promise: Promise<{ data: T | null; error: SupabaseError | null }>,
  context?: string
): Promise<{ data: T | null; error: SupabaseError | null }> {
  try {
    const result = await promise;
    if (result?.error) {
      logger.error(`[Supabase Error]${context ? ' ' + context + ':' : ''}`, result.error);
    }
    return result;
  } catch (e) {
    logger.error(`[Unexpected Error]${context ? ' ' + context + ':' : ''}`, e);
    return { data: null, error: { message: (e as Error)?.message || 'Network ya unexpected error.' } };
  }
}