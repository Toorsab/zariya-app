import { Alert } from 'react-native';
import { logger } from './logger';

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
export function handleSupabaseError(error, context) {
  if (!error) return false;

  // Always log full error for debugging, with context of what failed.
  logger.error(`[Supabase Error]${context ? ' ' + context + ':' : ''}`, error);

  const message = error.message || 'Kuch masla ho gaya, dobara koshish karein.';
  Alert.alert('Error', message);

  return true;
}

/**
 * Same as handleSupabaseError but silent (no Alert) — logs only.
 * Useful for background/non-critical operations (e.g. push token registration)
 * where surfacing an alert to the user would be noisy or confusing.
 */
export function logSupabaseError(error, context) {
  if (!error) return false;
  logger.error(`[Supabase Error - silent]${context ? ' ' + context + ':' : ''}`, error);
  return true;
}

/**
 * Wraps an async Supabase call, returning a consistent { data, error } shape
 * even if the call throws (e.g. network failure before Supabase responds).
 * Use this around calls that aren't already in a try/catch.
 */
export async function safeSupabaseCall(promise, context) {
  try {
    const result = await promise;
    if (result?.error) {
      logger.error(`[Supabase Error]${context ? ' ' + context + ':' : ''}`, result.error);
    }
    return result;
  } catch (e) {
    logger.error(`[Unexpected Error]${context ? ' ' + context + ':' : ''}`, e);
    return { data: null, error: { message: e?.message || 'Network ya unexpected error.' } };
  }
}
