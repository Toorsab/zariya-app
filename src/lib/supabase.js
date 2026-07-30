import { createClient } from '@supabase/supabase-js';
import { secureStorage } from './secureStorage';

// SECURITY HARDENING: moved out of hardcoded source into .env (see
// .env.example for the required keys) — same values, only the source
// changed. See .env's comment for why these two specific keys are
// public-by-design (anon key + RLS, public Mapbox token) rather than secrets.
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

// Custom fetch with separate timeouts for uploads vs regular requests
const customFetch = (url, options = {}) => {
  const controller = new AbortController();
  // Photo uploads need more time — 60s for uploads, 15s for everything else
  // ArrayBuffer is used for all storage uploads (Blob causes issues on Android)
  const isUpload = options.method === 'POST' && options.body instanceof ArrayBuffer;
  const timeout = setTimeout(
    () => controller.abort(),
    isUpload ? 60000 : 15000
  );
  return fetch(url, { ...options, signal: controller.signal })
    .finally(() => clearTimeout(timeout));
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: secureStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    // pkce removed — conflicts with Supabase Realtime WebSocket connections
  },
  global: {
    fetch: customFetch,
  },
  realtime: {
    params: {
      eventsPerSecond: 10,
    },
  },
});
