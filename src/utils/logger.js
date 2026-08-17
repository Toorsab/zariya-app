/**
 * Centralized logger.
 *
 * In development (__DEV__ true), all levels print to console.
 * In production builds (__DEV__ false), info/warn are silenced and only
 * error-level logs are kept — so EAS production/preview builds don't ship
 * with noisy console output, while real failures are still visible if you
 * connect a device log viewer.
 *
 * error() also reports to Sentry (see App.js for Sentry.init) — this is the
 * one place every handleSupabaseError/logSupabaseError/safeSupabaseCall call
 * across the app already funnels through, so hooking in here gives Sentry
 * coverage of real app errors without touching every call site individually.
 *
 * Usage:
 *   import { logger } from '../utils/logger';
 *   logger.info('Fetched bookings', bookings.length);
 *   logger.warn('Push token missing, skipping registration');
 *   logger.error('Booking insert failed', error);
 */
import * as Sentry from '@sentry/react-native';

const isDev = typeof __DEV__ !== 'undefined' ? __DEV__ : true;

function format(level, args) {
  const timestamp = new Date().toISOString();
  return [`[${timestamp}] [${level}]`, ...args];
}

// BUG FIX: `Error.prototype.message` / `.stack` are non-enumerable, so
// `JSON.stringify(someError)` returns "{}" — every real Error instance
// passed to logger.error() (thrown fetch errors, Supabase Realtime
// channel errors, etc.) was losing 100% of its useful info both in the
// console output and in what got sent to Sentry (e.g. Sentry issue
// REACT-NATIVE-K: "Worker bookings realtime subscription: {}"). This
// pulls the real fields out first so Error instances serialize properly;
// plain objects/strings behave exactly as before.
function serializeForLog(a) {
  if (typeof a === 'string') return a;
  if (a instanceof Error) {
    return JSON.stringify({
      name: a.name,
      message: a.message,
      stack: a.stack,
      ...a, // preserve any custom enumerable props (e.g. .code)
    });
  }
  try {
    return JSON.stringify(a);
  } catch (_) {
    return String(a);
  }
}

export const logger = {
  info: (...args) => {
    if (isDev) console.log(...format('INFO', args));
  },
  warn: (...args) => {
    if (isDev) console.warn(...format('WARN', args));
  },
  // Errors always log, even in production — these are the failures you'd
  // want surfaced in a connected device log or crash reporting pipeline.
  error: (...args) => {
    console.error(...format('ERROR', args));
    try {
      Sentry.captureMessage(
        args.map(serializeForLog).join(' '),
        'error'
      );
    } catch (_) {
      // Never let Sentry reporting itself break the app.
    }
  },
};
