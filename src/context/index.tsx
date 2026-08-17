// AuthContext index — Combined provider wrapper for backward compatibility
// All screens can continue using `useAuth()` from '@/context/AuthContext'
import React, { createContext, useContext, useMemo, ReactNode } from 'react';
import { supabase } from '../lib/supabase';
import { logSupabaseError } from '../utils/errors';
import { AuthProvider, useCoreAuth } from './AuthProvider';
import { PhoneAuthProvider, usePhoneAuth } from './PhoneAuthProvider';
import { ProfileProvider, useProfile } from './ProfileProvider';
import { OAuthProvider, useOAuth } from './OAuthProvider';
import type { AuthContextValue, OAuthResult } from './AuthTypes';

// Legacy combined context for backward compatibility
const LegacyAuthContext = createContext<AuthContextValue | null>(null);

// Internal provider that composes the legacy API from split providers
const LegacyAuthProvider = ({ children }: { children: ReactNode }) => {
  const core = useCoreAuth();
  const phone = usePhoneAuth();
  const profile = useProfile();
  const oauth = useOAuth();

  // Legacy signUp (email/password, full data upfront) - deprecated
  const signUp = async (
    email: string,
    password: string,
    name: string,
    phone: string,
    role: 'customer' | 'worker',
    serviceType: string | undefined,
    city: string | undefined
  ) => {
    throw new Error('Legacy signUp not supported — use phone OTP flow or signUpWithEmail');
  };

  // Legacy signInWithPhone (phone + password — uses email lookup)
  const signInWithPhone = async (phone: string, password: string) => {
    const trimmed = (phone || '').trim();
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

    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email: data[0].email,
      password,
    });
    if (authError) throw authError;
    return authData;
  };

  const signInWithEmailOrPhone = async (identifier: string, password: string) => {
    const trimmed = (identifier || '').trim();
    if (trimmed.includes('@')) {
      const { data, error } = await supabase.auth.signInWithPassword({ email: trimmed, password });
      if (error) throw error;
      return data;
    }
    return signInWithPhone(trimmed, password);
  };

  // Compose the legacy context value
  const value = useMemo<AuthContextValue>(() => ({
    user: core.user,
    profile: core.profile,
    loading: core.loading,
    signUp,
    signInWithPhone,
    signInWithEmailOrPhone,
    signInWithGoogle: oauth.signInWithGoogle,
    signInWithFacebook: oauth.signInWithFacebook,
    sendEmailOtp: phone.sendEmailOtp,
    verifyEmailOtp: phone.verifyEmailOtp,
    signUpWithEmail: phone.signUpWithEmail,
    resendSignupOtp: phone.resendSignupOtp,
    verifySignupOtp: phone.verifySignupOtp,
    sendPhoneOtp: phone.sendPhoneOtp,
    verifyPhoneOtp: phone.verifyPhoneOtp,
    createProfileStep: profile.createProfileStep,
    updateProfileStep: profile.updateProfileStep,
    completeOAuthProfile: profile.completeOAuthProfile,
    signOut: core.signOut,
    fetchProfile: core.fetchProfile,
  }), [
    core.user,
    core.profile,
    core.loading,
    core.fetchProfile,
    core.signOut,
    phone.sendEmailOtp,
    phone.verifyEmailOtp,
    phone.signUpWithEmail,
    phone.resendSignupOtp,
    phone.verifySignupOtp,
    phone.sendPhoneOtp,
    phone.verifyPhoneOtp,
    profile.createProfileStep,
    profile.updateProfileStep,
    profile.completeOAuthProfile,
    oauth.signInWithGoogle,
    oauth.signInWithFacebook,
  ]);

  return (
    <LegacyAuthContext.Provider value={value}>
      {children}
    </LegacyAuthContext.Provider>
  );
};

// Main export — wraps all 4 providers + legacy compatibility layer
export const AuthProviders = ({ children }: { children: ReactNode }) => (
  <AuthProvider>
    <PhoneAuthProvider>
      <ProfileProvider>
        <OAuthProvider>
          <LegacyAuthProvider>{children}</LegacyAuthProvider>
        </OAuthProvider>
      </ProfileProvider>
    </PhoneAuthProvider>
  </AuthProvider>
);

// Backward compatible hook — existing code continues to work
export const useAuth = () => {
  const ctx = useContext(LegacyAuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProviders');
  return ctx;
};

// Re-export new hooks for gradual migration
export { useCoreAuth, usePhoneAuth, useProfile, useOAuth };
export type { AuthContextValue, OAuthResult, Profile, ProfileData, CompleteOAuthProfileData, PhoneOtpResult, EmailOtpResult, SignUpResult } from './AuthTypes';