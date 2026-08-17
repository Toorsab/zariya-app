// SECURITY HARDENING: auth session (access token + refresh token) was being
// persisted via plain AsyncStorage, which stores data as unencrypted JSON on
// disk — readable by anything with filesystem access on a rooted/jailbroken
// device, or via a backup extraction. This adapter swaps that for
// expo-secure-store, which is backed by the iOS Keychain / Android Keystore.
//
// Exposes the same three-method shape Supabase's `createClient({ auth:
// { storage } })` already expects (getItem/setItem/removeItem returning
// Promises) — this is a drop-in replacement for the AsyncStorage import in
// lib/supabase.js, nothing else about the client config changes.
//
// SecureStore has a platform size limit (Expo's docs: values should stay
// under ~2048 bytes on iOS Keychain). A Supabase session blob (access token
// + refresh token + user object) is normally well under that, but user
// metadata could occasionally push it over. Rather than risk a silent write
// failure breaking login persistence, oversized values fall back to
// AsyncStorage for that key only, with a dev-only log — the same graceful,
// non-breaking approach used elsewhere in this app's error handling.
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { logger } from '../utils/logger';

const SECURE_STORE_SAFE_BYTE_LIMIT = 2000;

// SecureStore keys must be alphanumeric plus '.', '-', '_' — Supabase's
// storage keys (e.g. "sb-<ref>-auth-token") already satisfy this, but this
// keeps the adapter safe if that ever changes.
function sanitizeKey(key) {
  return key.replace(/[^a-zA-Z0-9._-]/g, '_');
}

export const secureStorage = {
  async getItem(key) {
    const safeKey = sanitizeKey(key);
    try {
      const value = await SecureStore.getItemAsync(safeKey);
      if (value !== null) return value;
    } catch (e) {
      logger.warn('secureStorage.getItem: SecureStore read failed, checking AsyncStorage fallback', e?.message);
    }
    // Not in SecureStore (or read failed) — check the oversized-value fallback location.
    return AsyncStorage.getItem(`fallback:${safeKey}`);
  },

  async setItem(key, value) {
    const safeKey = sanitizeKey(key);
    // Plain string length (UTF-16 code units) rather than exact UTF-8 byte
    // count — Blob isn't reliably available in the Hermes JS engine used by
    // React Native, and this only needs to be a conservative safety margin,
    // not an exact byte count (the 2000 threshold already sits comfortably
    // under SecureStore's ~2048-byte practical limit).
    const approxByteLength = value.length;
    if (approxByteLength > SECURE_STORE_SAFE_BYTE_LIMIT) {
      logger.warn('secureStorage.setItem: value exceeds SecureStore safe size, using AsyncStorage fallback for this key', safeKey);
      await AsyncStorage.setItem(`fallback:${safeKey}`, value);
      // BUG FIX: also clear any older value already sitting in SecureStore
      // for this key. getItem() checks SecureStore first and returns it if
      // non-null — without this, a stale/outdated token left behind in
      // SecureStore would keep being returned instead of the fresh one
      // that was just written to the fallback location.
      await SecureStore.deleteItemAsync(safeKey).catch(() => {});
      return;
    }
    try {
      await SecureStore.setItemAsync(safeKey, value);
      // Clear any stale fallback copy now that SecureStore holds the current value.
      await AsyncStorage.removeItem(`fallback:${safeKey}`).catch(() => {});
    } catch (e) {
      logger.warn('secureStorage.setItem: SecureStore write failed, using AsyncStorage fallback', e?.message);
      await AsyncStorage.setItem(`fallback:${safeKey}`, value);
      // BUG FIX: same stale-value problem as above — a previous successful
      // SecureStore write for this key must not be left behind to shadow
      // the newer value we just wrote to the fallback.
      await SecureStore.deleteItemAsync(safeKey).catch(() => {});
    }
  },

  async removeItem(key) {
    const safeKey = sanitizeKey(key);
    try {
      await SecureStore.deleteItemAsync(safeKey);
    } catch (e) {
      logger.warn('secureStorage.removeItem: SecureStore delete failed', e?.message);
    }
    await AsyncStorage.removeItem(`fallback:${safeKey}`).catch(() => {});
  },
};
