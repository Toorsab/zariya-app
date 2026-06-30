import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import * as WebBrowser from 'expo-web-browser';
import { supabase } from '../lib/supabase';
import { registerForPushNotifications } from '../lib/notifications';
import { logSupabaseError } from '../utils/errors';

WebBrowser.maybeCompleteAuthSession();

const AuthContext = createContext({});

// Startup timeout — agar itne ms mein session/profile nahi aaya to
// loading false kar do taake user blank screen pe na atkay
const STARTUP_TIMEOUT_MS = 6000;

export const AuthProvider = ({ children }) => {
  const [user, setUser]       = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const isMounted             = useRef(true);
  const profileFetched        = useRef(false); // guard: ek baar hi fetch ho
  const startupTimer          = useRef(null);  // safety timeout ref

  // ── Safety timeout ─────────────────────────────────────────────────────
  // Agar 6 seconds mein kuch nahi hua (Supabase hang, network issue) to
  // loading false kar do — user Login screen dekhega, blank nahi
  const startSafetyTimer = () => {
    clearTimeout(startupTimer.current);
    startupTimer.current = setTimeout(() => {
      if (isMounted.current) {
        logSupabaseError(
          { message: 'Startup timeout — loading force-cleared after 6s' },
          'AuthContext startup'
        );
        setLoading(false);
      }
    }, STARTUP_TIMEOUT_MS);
  };

  const clearSafetyTimer = () => clearTimeout(startupTimer.current);
  // ───────────────────────────────────────────────────────────────────────

  const fetchProfile = async (userId) => {
    // Guard: ek session change pe ek baar hi fetch
    if (profileFetched.current) return;
    profileFetched.current = true;
    try {
      // No retry here — retry causes 500ms-2s extra delay on every startup.
      // Single fast query; if it fails, setLoading(false) to unblock UI.
      const { data, error } = await supabase
        .from('profiles')
        .select('id, name, phone, email, role, service_type, is_available, is_verified, verification_status, city, bio, auto_assign_enabled, show_phone, auth_provider, push_token, created_at, profile_photo_url, avg_rating, working_hours')
        .eq('id', userId)
        .single();

      if (!isMounted.current) return;
      clearSafetyTimer();

      if (error) {
        logSupabaseError(error, 'fetchProfile');
        setLoading(false);
        return;
      }
      setProfile(data);
      setLoading(false);

      // Push token registration — fire and forget, never blocks startup
      if (data?.id) {
        registerForPushNotifications(data.id).catch((e) =>
          logSupabaseError({ message: e?.message }, 'registerForPushNotifications')
        );
      }
    } catch (e) {
      logSupabaseError({ message: e?.message }, 'fetchProfile exception');
      if (isMounted.current) {
        clearSafetyTimer();
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    isMounted.current    = true;
    profileFetched.current = false;

    // Start safety timer immediately
    startSafetyTimer();

    // Use onAuthStateChange ONLY — no parallel getSession() call.
    // onAuthStateChange fires INITIAL_SESSION synchronously from AsyncStorage
    // (cached session) which is fast. getSession() + onAuthStateChange together
    // cause a race that sometimes hangs on cold start.
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!isMounted.current) return;

      setUser(session?.user ?? null);

      if (session?.user) {
        fetchProfile(session.user.id);
      } else {
        // No session — user not logged in, show auth screen immediately
        profileFetched.current = false;
        setProfile(null);
        clearSafetyTimer();
        setLoading(false);
      }
    });

    return () => {
      isMounted.current = false;
      clearSafetyTimer();
      listener.subscription.unsubscribe();
    };
  }, []);

  // Exposed for screens that need to re-fetch after profile updates
  const fetchProfileExternal = async (userId) => {
    profileFetched.current = false; // allow re-fetch
    await fetchProfile(userId);
  };

  // ── signUp ──────────────────────────────────────────────────────────────
  const signUp = async (email, password, name, phone, role, serviceType, city) => {
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) throw error;
    if (data.user) {
      const { error: profileError } = await supabase.from('profiles').insert({
        id: data.user.id,
        name,
        phone,
        email,
        role,
        service_type: role === 'worker' ? serviceType : null,
        is_available: false,
        is_verified: false,
        city: city || null,
        auto_assign_enabled: false,
        show_phone: true,
        auth_provider: 'phone',
      });
      if (profileError) throw profileError;
    }
    return data;
  };

  // ── Phone login ─────────────────────────────────────────────────────────
  const _signInWithEmail = async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
  };

  const signInWithPhone = async (phone, password) => {
    const trimmed = (phone || '').trim();
    const { data, error } = await supabase
      .from('profiles')
      .select('email')
      .eq('phone', trimmed)
      .maybeSingle();

    if (error) {
      if (error.code === 'PGRST116') {
        logSupabaseError(error, 'signInWithPhone: duplicate phone numbers');
        throw new Error('Is number pe ek se zyada accounts hain. Admin se rabta karein.');
      }
      logSupabaseError(error, 'signInWithPhone: phone lookup');
      throw new Error('Is number pe koi account nahi mila');
    }
    if (!data?.email) throw new Error('Is number pe koi account nahi mila');
    return _signInWithEmail(data.email, password);
  };

  const signInWithEmailOrPhone = async (identifier, password) => {
    const trimmed = (identifier || '').trim();
    if (trimmed.includes('@')) return _signInWithEmail(trimmed, password);
    return signInWithPhone(trimmed, password);
  };

  // ── Google Auth (customers only) ────────────────────────────────────────
  const signInWithGoogle = async () => {
    try {
      const { makeRedirectUri } = await import('expo-auth-session');
      const redirectUri = makeRedirectUri({ scheme: 'zariya', path: 'auth/callback' });

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: redirectUri,
          queryParams: { access_type: 'offline', prompt: 'consent' },
        },
      });
      if (error) throw error;

      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectUri);
      if (result.type !== 'success') return { success: false, cancelled: true };

      const url = result.url;
      const params = new URLSearchParams(url.split('#')[1] || url.split('?')[1] || '');
      const accessToken  = params.get('access_token');
      const refreshToken = params.get('refresh_token');
      if (!accessToken) throw new Error('Google login se token nahi mila');

      const { data: sessionData, error: sessionError } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      if (sessionError) throw sessionError;

      const authUser = sessionData?.user;
      if (!authUser) throw new Error('User info nahi mili');

      const { data: existingProfile } = await supabase
        .from('profiles')
        .select('id, role')
        .eq('id', authUser.id)
        .maybeSingle();

      if (existingProfile) {
        await fetchProfileExternal(authUser.id);
        return { success: true, needsProfile: false };
      }

      return {
        success: true,
        needsProfile: true,
        userId: authUser.id,
        name: authUser.user_metadata?.full_name || authUser.user_metadata?.name || '',
        email: authUser.email,
      };
    } catch (e) {
      logSupabaseError({ message: e?.message }, 'Google sign-in');
      throw e;
    }
  };

  // ── signOut ─────────────────────────────────────────────────────────────
  const signOut = async () => {
    if (profile?.role === 'worker' && profile?.id) {
      await supabase.from('profiles').update({ is_available: false }).eq('id', profile.id)
        .catch(e => logSupabaseError({ message: e?.message }, 'signOut: worker offline'));
    }
    profileFetched.current = false;
    const { error } = await supabase.auth.signOut();
    if (error) logSupabaseError(error, 'signOut');
    setProfile(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{
      user, profile, loading,
      signUp,
      signInWithPhone,
      signInWithEmailOrPhone,
      signInWithGoogle,
      signOut,
      fetchProfile: fetchProfileExternal,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
