import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import { Alert, AppState } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { supabase } from '../lib/supabase';
import { registerForPushNotifications } from '../lib/notifications';
import { logSupabaseError } from '../utils/errors';

WebBrowser.maybeCompleteAuthSession();

const AuthContext = createContext({});

// Startup timeout — agar itne ms mein session/profile nahi aaya to
// loading false kar do taake user blank screen pe na atkay
const STARTUP_TIMEOUT_MS = 6000;

// Used in the suspended-account message shown to banned users.
const SUPPORT_WHATSAPP = '923706325098';

export const AuthProvider = ({ children }) => {
  const [user, setUser]       = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const isMounted             = useRef(true);
  const profileFetched        = useRef(false); // guard: ek baar hi fetch ho
  const startupTimer          = useRef(null);  // safety timeout ref

  // BUG FIX (verified-bugs pass): registerForPushNotifications only ran
  // once per fetchProfile call (login/session-restore), with 3 quick
  // retries inside it — if all 3 failed (e.g. genuinely no network at that
  // exact moment), push notifications never got registered for the rest of
  // that session, even after the network came back. This retries once more
  // whenever the app returns to foreground, but only if we still don't have
  // a push_token on the profile — so it doesn't keep hammering
  // getExpoPushTokenAsync for users who already have a working token.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && user?.id && profile && !profile.push_token) {
        registerForPushNotifications(user.id)
          .then((token) => {
            // Refresh local profile state on success so this stops retrying
            // once it actually works — registerForPushNotifications already
            // saved the token to the DB, this just syncs local state to match.
            if (token) fetchProfile(user.id);
          })
          .catch((e) =>
            logSupabaseError({ message: e?.message }, 'registerForPushNotifications: foreground retry')
          );
      }
    });
    return () => subscription.remove();
  }, [user?.id, profile?.push_token]);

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
      // SECURITY FIX (verified-bugs pass, Phase 3): switched from a direct
      // `.from('profiles').select(...).eq('id', userId)` to this RPC —
      // direct column-level SELECT on `phone` is now revoked for everyone
      // (it was bulk-readable by any authenticated user via the REST API
      // before this fix). get_my_profile() is SECURITY DEFINER and always
      // scoped to auth.uid() internally, so it can safely return the full
      // row (including phone) for the CALLING user's own profile only —
      // every call site of fetchProfile already only ever passes the
      // current session's own userId, so this is a behavior-preserving swap.
      const { data: rows, error } = await supabase.rpc('get_my_profile');
      const data = rows?.[0] || null;

      if (!isMounted.current) return;
      clearSafetyTimer();

      if (error) {
        logSupabaseError(error, 'fetchProfile');
        // BUG FIX (Sentry-reported, PGRST116 "0 rows"): previously just set
        // loading=false and returned here — but with `user` still set and
        // `profile` still null, RootNavigation's `user && !profile` check
        // shows BrandSplash forever with no way out (no retry, no logout).
        // This genuinely happened in production (profile row missing for
        // an otherwise-valid session — e.g. a signup race condition).
        // Sign out instead, so the user lands back on the login screen
        // rather than being trapped on an infinite spinner.
        profileFetched.current = false;
        setProfile(null);
        setUser(null);
        setLoading(false);
        supabase.auth.signOut().catch((e) =>
          logSupabaseError({ message: e?.message }, 'fetchProfile: error-recovery signOut')
        );
        Alert.alert(
          'Zariya',
          'Profile load nahi ho saka. Dobara login karein.'
        );
        return;
      }

      // ── Ban enforcement ────────────────────────────────────────────────
      // Admin panel can suspend a profile (is_suspended = true). DB trigger
      // already blocks their bookings server-side; this closes the loop on
      // the client so a banned user is signed out immediately instead of
      // sitting on the home screen with a stale session.
      if (data?.is_suspended) {
        profileFetched.current = false;
        setProfile(null);
        setUser(null);
        setLoading(false);
        if (data.role === 'worker') {
          supabase.from('profiles')
            .update({ is_available: false })
            .eq('id', data.id)
            // NOTE: this is a Supabase PostgrestBuilder, not a native Promise —
            // it only implements .then(), not .catch(). Calling .catch() directly
            // throws "TypeError: ...catch is not a function" (Sentry REACT-NATIVE-2).
            // .then(onfulfilled, onrejected) is the safe fire-and-forget pattern.
            .then(undefined, (e) => logSupabaseError({ message: e?.message }, 'fetchProfile: banned worker offline'));
        }
        supabase.auth.signOut().catch((e) =>
          logSupabaseError({ message: e?.message }, 'fetchProfile: banned signOut')
        );
        Alert.alert(
          'Account Suspended',
          `Aapka account suspend kar diya gaya hai. Madad ke liye WhatsApp karein: ${SUPPORT_WHATSAPP}`
        );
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

      // Profile insert hone ke baad turant fetch karo — warna onAuthStateChange
      // se profile fetch race condition hogi aur pehli baar blank screen dikhe gi
      profileFetched.current = false;
      await fetchProfile(data.user.id);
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
    // SECURITY FIX (verified-bugs pass, Phase 3): previously selected
    // directly from `profiles` filtered by phone — this required
    // column-level SELECT access on `phone`, which has since been revoked
    // (that column was readable in bulk by any authenticated user via a
    // direct REST API call, exposing every user's phone number). This RPC
    // does the same lookup server-side instead.
    const { data, error } = await supabase.rpc('get_email_by_phone', { p_phone: trimmed });

    if (error) {
      logSupabaseError(error, 'signInWithPhone: phone lookup');
      throw new Error('Is number pe koi account nahi mila');
    }
    if (!data || data.length === 0) throw new Error('Is number pe koi account nahi mila');
    if (data.length > 1) {
      logSupabaseError({ message: 'Duplicate phone numbers' }, 'signInWithPhone: duplicate phone numbers');
      throw new Error('Is number pe ek se zyada accounts hain. Admin se rabta karein.');
    }
    if (!data[0]?.email) throw new Error('Is number pe koi account nahi mila');
    return _signInWithEmail(data[0].email, password);
  };

  const signInWithEmailOrPhone = async (identifier, password) => {
    const trimmed = (identifier || '').trim();
    if (trimmed.includes('@')) return _signInWithEmail(trimmed, password);
    return signInWithPhone(trimmed, password);
  };

  // ── OAuth (Google + Facebook, shared deep-link handling) ────────────────
  // Both providers return to the SAME deep link. This must be registered as
  // a Redirect URL in Supabase → Auth → URL Config for it to work, and (for
  // Facebook) the Facebook provider must be enabled in Supabase → Auth →
  // Providers with a valid Facebook App ID/Secret from a Facebook Developer
  // app whose OAuth redirect URI is also set to this same value.
  const OAUTH_REDIRECT_URI = 'zariya://google-auth';

  const _signInWithOAuthProvider = async (provider) => {
    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: OAUTH_REDIRECT_URI,
          queryParams: provider === 'google'
            ? { access_type: 'offline', prompt: 'consent' }
            : undefined,
          skipBrowserRedirect: true,
        },
      });
      if (error) throw error;

      // Open browser — user logs in, provider redirects back to
      // zariya://google-auth with session tokens in the URL.
      const result = await WebBrowser.openAuthSessionAsync(data.url, OAUTH_REDIRECT_URI);

      if (result.type !== 'success' || !result.url) {
        return { success: false, cancelled: true };
      }

      // Extract tokens from the returned deep-link URL and set the session
      // (implicit flow returns them in the URL fragment/query).
      const returnedUrl = result.url;
      const frag = returnedUrl.includes('#')
        ? returnedUrl.split('#')[1]
        : returnedUrl.split('?')[1];
      const params = new URLSearchParams(frag || '');
      const access_token = params.get('access_token');
      const refresh_token = params.get('refresh_token');

      if (access_token && refresh_token) {
        await supabase.auth.setSession({ access_token, refresh_token });
      }

      let { data: sessionData } = await supabase.auth.getSession();
      let authUser = sessionData?.session?.user;

      if (!authUser) {
        // Session not set yet — wait briefly and retry
        await new Promise(r => setTimeout(r, 1500));
        const { data: retryData } = await supabase.auth.getSession();
        authUser = retryData?.session?.user;
        if (!authUser) throw new Error(`${provider === 'google' ? 'Google' : 'Facebook'} login ke baad session nahi mili`);
      }

      return await handleOAuthUser(authUser, provider);

    } catch (e) {
      logSupabaseError({ message: e?.message }, `${provider} sign-in`);
      throw e;
    }
  };

  const signInWithGoogle = () => _signInWithOAuthProvider('google');
  const signInWithFacebook = () => _signInWithOAuthProvider('facebook');

  // Helper — check if an OAuth user (Google or Facebook) already has a
  // profile row; if not, hand back what's needed for the role-choice /
  // profile-completion screen. Works for both customer and worker signups —
  // the completion screen decides the role, this just reports the raw user.
  const handleOAuthUser = async (authUser, provider) => {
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
      provider,
      name: authUser.user_metadata?.full_name || authUser.user_metadata?.name || '',
      email: authUser.email,
    };
  };

  // ── Email registration (full data + password, OTP-confirmed) ────────────
  // Unlike sendEmailOtp/verifyEmailOtp (passwordless login-only, type:'email'),
  // this collects everything upfront — name/role/city/service — and password,
  // stashes it in the auth user's metadata at signUp time, then creates the
  // profile once the signup OTP is verified. Uses type:'signup', NOT
  // type:'email' — these are different Supabase OTP flows with different
  // email templates (Confirm Signup vs Magic Link) and different token
  // scopes; using the wrong type here fails verification even with a
  // correct code.
  const signUpWithEmail = async (email, password, name, role, serviceType, city) => {
    const trimmedEmail = (email || '').trim().toLowerCase();
    const { data, error } = await supabase.auth.signUp({
      email: trimmedEmail,
      password,
      options: {
        data: {
          name: (name || '').trim(),
          role,
          service_type: role === 'worker' ? serviceType : null,
          city: city || null,
        },
      },
    });
    if (error) throw error;
    // If email confirmation is off in the Supabase dashboard, data.session
    // is already set here (no OTP needed) — the calling screen should check
    // needsVerification and skip straight to the app in that case.
    return { email: trimmedEmail, needsVerification: !data.session };
  };

  const resendSignupOtp = async (email) => {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: (email || '').trim().toLowerCase(),
    });
    if (error) throw error;
  };

  const verifySignupOtp = async (email, token) => {
    const { data, error } = await supabase.auth.verifyOtp({
      email: (email || '').trim().toLowerCase(),
      token: (token || '').trim(),
      type: 'signup',
    });
    if (error) throw error;
    const authUser = data?.user;
    if (!authUser) throw new Error('Verification ke baad user nahi mila');

    // Guard against a duplicate/retry double-creating the profile.
    const { data: existing } = await supabase
      .from('profiles')
      .select('id')
      .eq('id', authUser.id)
      .maybeSingle();
    if (existing) {
      await fetchProfileExternal(authUser.id);
      return;
    }

    const meta = authUser.user_metadata || {};
    const { error: insertError } = await supabase.from('profiles').insert({
      id: authUser.id,
      name: meta.name || authUser.email?.split('@')[0] || 'Customer',
      email: authUser.email,
      phone: null,
      role: meta.role || 'customer',
      service_type: meta.role === 'worker' ? meta.service_type : null,
      is_available: false,
      is_verified: false,
      city: meta.city || null,
      auto_assign_enabled: false,
      show_phone: false,
      auth_provider: 'email',
    });
    if (insertError) throw insertError;
    await fetchProfileExternal(authUser.id);
  };

  // ── Email OTP (passwordless login — kept for now, no active callers
  // Used when the unified login/signup identifier field detects an "@".
  // Free on Supabase (unlike SMS OTP). Works for both existing users
  // (logs them in) and brand-new emails (creates an auth user on verify;
  // the calling screen then checks for a profile row same as OAuth).
  const sendEmailOtp = async (email) => {
    const trimmed = (email || '').trim().toLowerCase();
    const { error } = await supabase.auth.signInWithOtp({
      email: trimmed,
      options: { shouldCreateUser: true },
    });
    if (error) throw error;
    return trimmed;
  };

  const verifyEmailOtp = async (email, token) => {
    const { data, error } = await supabase.auth.verifyOtp({
      email: (email || '').trim().toLowerCase(),
      token: (token || '').trim(),
      type: 'email',
    });
    if (error) throw error;
    const authUser = data?.user;
    if (!authUser) throw new Error('Verification ke baad user nahi mila');
    return await handleOAuthUser(authUser, 'email');
  };

  // Used by the profile-completion screen after Google / Facebook / Email
  // OTP sign-in for a brand-new user, once role + city (+ service for
  // workers) are collected.
  const completeOAuthProfile = async (userId, { name, email, city, role, serviceType, provider }) => {
    const { error } = await supabase.from('profiles').insert({
      id: userId,
      name: (name || '').trim(),
      email: email || null,
      phone: null,        // OAuth/email users don't have a phone on file
      role,
      service_type: role === 'worker' ? serviceType : null,
      is_available: false,
      is_verified: false,
      city,
      auto_assign_enabled: false,
      show_phone: false,  // phone is null anyway; keep hidden by default
      auth_provider: provider,
    });
    if (error) throw error;
    await fetchProfileExternal(userId);
  };

  // ── Phone OTP Signup (new flow) ────────────────────────────────────────────
  // Step 1: Send OTP to phone number
  const sendPhoneOtp = async (phone) => {
    const trimmed = (phone || '').trim();
    if (!/^03\d{9}$/.test(trimmed)) {
      throw new Error('Phone number 03 se shuru aur 11 digits ka hona chahiye');
    }
    const { error } = await supabase.auth.signInWithOtp({
      phone: trimmed,
      options: { shouldCreateUser: true },
    });
    if (error) throw error;
    return trimmed;
  };

  // Step 2: Verify OTP and create/get auth user
  const verifyPhoneOtp = async (phone, token) => {
    const trimmed = (phone || '').trim();
    const { data, error } = await supabase.auth.verifyOtp({
      phone: trimmed,
      token: (token || '').trim(),
      type: 'sms',
    });
    if (error) throw error;
    const authUser = data?.user;
    if (!authUser) throw new Error('Verification ke baad user nahi mila');

    // Check if profile already exists
    const { data: existingProfile } = await supabase
      .from('profiles')
      .select('id, role')
      .eq('id', authUser.id)
      .maybeSingle();

    if (existingProfile) {
      await fetchProfileExternal(authUser.id);
      return { success: true, needsProfile: false, userId: authUser.id };
    }

    // New user - profile needs to be created step by step
    // Generate email from phone for internal use
    const autoEmail = `${trimmed}@zariya.app`;

    return {
      success: true,
      needsProfile: true,
      userId: authUser.id,
      phone: trimmed,
      email: autoEmail,
    };
  };

  // Step 3+: Create or update profile with partial data (for step-by-step onboarding)
  const createProfileStep = async (userId, profileData) => {
    const { error } = await supabase.from('profiles').insert({
      id: userId,
      name: profileData.name || null,
      phone: profileData.phone || null,
      email: profileData.email || null,
      role: profileData.role || 'customer',
      service_type: profileData.serviceType || null,
      age: profileData.age || null,
      city: profileData.city || null,
      cnic: profileData.cnic || null,
      cnic_front_url: profileData.cnicFrontUrl || null,
      cnic_back_url: profileData.cnicBackUrl || null,
      selfie_url: profileData.selfieUrl || null,
      is_available: false,
      is_verified: false,
      verification_status: profileData.cnic ? 'pending' : 'not_started',
      auto_assign_enabled: false,
      show_phone: true,
      auth_provider: 'phone',
    });
    if (error) throw error;
    await fetchProfileExternal(userId);
  };

  const updateProfileStep = async (userId, profileData) => {
    const { error } = await supabase.from('profiles').update(profileData).eq('id', userId);
    if (error) throw error;
    await fetchProfileExternal(userId);
  };

  // ── signOut ─────────────────────────────────────────────────────────────
  const signOut = async () => {
    // First clear local state immediately — UI responds instantly
    // even if the Supabase network call is slow or fails
    profileFetched.current = false;
    setProfile(null);
    setUser(null);

    // Worker offline — best effort, don't block logout
    if (profile?.role === 'worker' && profile?.id) {
      // NOTE: PostgrestBuilder only implements .then(), not .catch() — it's a
      // thenable, not a native Promise. Calling .catch() directly threw
      // "TypeError: ...catch is not a function" in production (Sentry
      // REACT-NATIVE-2, culprit: signOut). .then(onfulfilled, onrejected) is
      // the safe fire-and-forget pattern for a raw query builder.
      supabase.from('profiles')
        .update({ is_available: false })
        .eq('id', profile.id)
        .then(undefined, e => logSupabaseError({ message: e?.message }, 'signOut: worker offline'));
    }

    // Sign out from Supabase — best effort
    supabase.auth.signOut()
      .catch(e => logSupabaseError({ message: e?.message }, 'signOut'));
  };

  return (
    <AuthContext.Provider value={{
      user, profile, loading,
      signUp,
      signInWithPhone,
      signInWithEmailOrPhone,
      signInWithGoogle,
      signInWithFacebook,
      sendEmailOtp,
      verifyEmailOtp,
      signUpWithEmail,
      verifySignupOtp,
      resendSignupOtp,
      // Phone OTP signup flow (new)
      sendPhoneOtp,
      verifyPhoneOtp,
      createProfileStep,
      updateProfileStep,
      completeOAuthProfile,
      signOut,
      fetchProfile: fetchProfileExternal,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
