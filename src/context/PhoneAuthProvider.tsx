// PhoneAuthProvider — Phone & Email OTP flows
import React, { createContext, useContext, useCallback, useMemo } from 'react';
import { supabase } from '../lib/supabase';
import { logSupabaseError } from '../utils/errors';
import { toE164 } from '../utils/phone';
import { retryAsync } from '../utils/retry';
import type { PhoneAuthAPI, PhoneOtpResult, EmailOtpResult } from './AuthTypes';
import { useCoreAuth } from './AuthProvider';

const PhoneAuthContext = createContext<PhoneAuthAPI | null>(null);

// NETWORK RESILIENCE: signInWithOtp/verifyOtp used to be single-shot — a
// transient blip (cold connection, one dropped packet on a weak mobile
// network) surfaced immediately as a hard failure, forcing the user to
// notice, retry manually, and sometimes burn their OTP resend cooldown for
// nothing. Wrapped with the same retryAsync used for fetchProfile
// elsewhere: retries transient failures a couple of times with backoff,
// but does NOT retry validation/auth errors (wrong code, rate limit,
// already-registered) since those won't succeed on retry and retrying them
// would just look like the app is stuck.
const otpShouldRetry = (error: any) => {
  if (!error) return false;
  const message = (error.message || '').toLowerCase();
  const nonRetryableHints = [
    'invalid', 'expired', 'token', 'rate limit', 'already registered',
    'not authorized', 'permission denied',
  ];
  return !nonRetryableHints.some((hint) => message.includes(hint));
};

export const PhoneAuthProvider = ({ children }: { children: React.ReactNode }) => {
  const { fetchProfile } = useCoreAuth();

  const sendPhoneOtp = useCallback(async (phone: string): Promise<string> => {
    const trimmed = (phone || '').trim();
    const e164 = toE164(trimmed); // throws the friendly validation error itself
    const { error } = await retryAsync(
      () => supabase.auth.signInWithOtp({ phone: e164, options: { shouldCreateUser: true } }),
      3,
      { shouldRetry: otpShouldRetry }
    );
    if (error) throw error;
    return trimmed;
  }, []);

  const verifyPhoneOtp = useCallback(async (phone: string, token: string): Promise<PhoneOtpResult> => {
    const trimmed = (phone || '').trim();
    const e164 = toE164(trimmed);
    const { data, error } = await retryAsync(
      () => supabase.auth.verifyOtp({ phone: e164, token: (token || '').trim(), type: 'sms' }),
      3,
      { shouldRetry: otpShouldRetry }
    );
    if (error) throw error;
    const authUser = data?.user;
    if (!authUser) throw new Error('Verification ke baad user nahi mila');

    const { data: existingProfile } = await supabase
      .from('profiles')
      .select('id, role')
      .eq('id', authUser.id)
      .maybeSingle();

    if (existingProfile) {
      // BUG FIX: dropped the redundant `await fetchProfile(authUser.id)`
      // here — verifyOtp() above already fires Supabase's
      // onAuthStateChange listener, which independently triggers its own
      // fetchProfile. Calling it again doubled the network load at login.
      return { success: true, needsProfile: false, userId: authUser.id };
    }

    const autoEmail = `${trimmed}@zariya.app`;
    return { success: true, needsProfile: true, userId: authUser.id, phone: trimmed, email: autoEmail };
  }, []);

  const sendEmailOtp = useCallback(async (email: string): Promise<string> => {
    const trimmed = (email || '').trim().toLowerCase();
    const { error } = await retryAsync(
      () => supabase.auth.signInWithOtp({ email: trimmed, options: { shouldCreateUser: true } }),
      3,
      { shouldRetry: otpShouldRetry }
    );
    if (error) throw error;
    return trimmed;
  }, []);

  const verifyEmailOtp = useCallback(async (email: string, token: string): Promise<EmailOtpResult> => {
    const { data, error } = await retryAsync(
      () => supabase.auth.verifyOtp({
        email: (email || '').trim().toLowerCase(),
        token: (token || '').trim(),
        type: 'email',
      }),
      3,
      { shouldRetry: otpShouldRetry }
    );
    if (error) throw error;
    const authUser = data?.user;
    if (!authUser) throw new Error('Verification ke baad user nahi mila');

    const { data: existingProfile } = await supabase
      .from('profiles')
      .select('id, role')
      .eq('id', authUser.id)
      .maybeSingle();

    if (existingProfile) {
      // BUG FIX: same redundant-refetch issue as verifyPhoneOtp above —
      // onAuthStateChange already handles it once verifyOtp() sets the
      // session.
      return { success: true, needsProfile: false, userId: authUser.id };
    }

    return {
      success: true,
      needsProfile: true,
      userId: authUser.id,
      provider: 'email',
      name: authUser.user_metadata?.full_name || authUser.user_metadata?.name || '',
      email: authUser.email,
    };
  }, []);

  const signUpWithEmail = useCallback(async (
    email: string,
    password: string,
    name: string,
    role: 'customer' | 'worker',
    serviceType: string | undefined,
    city: string | undefined
  ) => {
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
    return { email: trimmedEmail, needsVerification: !data.session };
  }, []);

  const resendSignupOtp = useCallback(async (email: string) => {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: (email || '').trim().toLowerCase(),
    });
    if (error) throw error;
  }, []);

  const verifySignupOtp = useCallback(async (email: string, token: string) => {
    const { data, error } = await supabase.auth.verifyOtp({
      email: (email || '').trim().toLowerCase(),
      token: (token || '').trim(),
      type: 'signup',
    });
    if (error) throw error;
    const authUser = data?.user;
    if (!authUser) throw new Error('Verification ke baad user nahi mila');

    const { data: existing } = await supabase
      .from('profiles')
      .select('id')
      .eq('id', authUser.id)
      .maybeSingle();
    if (existing) {
      // BUG FIX: dropped the redundant `await fetchProfile(authUser.id)`
      // here — same reasoning as verifyPhoneOtp/verifyEmailOtp above.
      // (The refetch further below, after inserting a brand-new profile
      // row, is NOT redundant and stays — the automatic fetch triggered by
      // onAuthStateChange can run before that insert completes and find
      // nothing, so an explicit refetch afterwards is genuinely needed.)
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
    await fetchProfile(authUser.id);
  }, [fetchProfile]);

  const value = useMemo(() => ({
    sendPhoneOtp,
    verifyPhoneOtp,
    sendEmailOtp,
    verifyEmailOtp,
    signUpWithEmail,
    resendSignupOtp,
    verifySignupOtp,
  }), [sendPhoneOtp, verifyPhoneOtp, sendEmailOtp, verifyEmailOtp, signUpWithEmail, resendSignupOtp, verifySignupOtp]);

  return (
    <PhoneAuthContext.Provider value={value}>
      {children}
    </PhoneAuthContext.Provider>
  );
};

export const usePhoneAuth = () => {
  const ctx = useContext(PhoneAuthContext);
  if (!ctx) throw new Error('usePhoneAuth must be used within PhoneAuthProvider');
  return ctx;
};