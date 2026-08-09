// AuthTypes.ts — Shared TypeScript types for auth system
import type { User } from '@supabase/supabase-js';

// Profile types (mirror Supabase profiles table)
export interface Profile {
  id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  role: 'customer' | 'worker' | 'admin';
  service_type: string | null;
  age: number | null;
  city: string | null;
  cnic: string | null;
  cnic_front_url: string | null;
  cnic_back_url: string | null;
  selfie_url: string | null;
  is_available: boolean;
  is_verified: boolean;
  verification_status: 'not_started' | 'pending' | 'approved' | 'rejected';
  auto_assign_enabled: boolean;
  show_phone: boolean;
  auth_provider: 'phone' | 'email' | 'google' | 'facebook';
  push_token: string | null;
  working_hours: {
    morning: boolean;
    afternoon: boolean;
    evening: boolean;
  };
  bio: string | null;
  experience: string | null;
  skills: string[];
  courses: Array<{ id: string; title: string; completed_at: string }>;
  profile_photo_url: string | null;
  last_lat: number | null;
  last_lng: number | null;
  location_updated_at: string | null;
  avg_rating: number | null;
  is_admin: boolean;
  is_suspended: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProfileData {
  name?: string;
  phone?: string;
  email?: string;
  role?: 'customer' | 'worker';
  serviceType?: string;
  age?: number;
  city?: string;
  cnic?: string;
  cnicFrontUrl?: string;
  cnicBackUrl?: string;
  selfieUrl?: string;
  // Set when this profile is being created via the worker wizard after an
  // OAuth (Google/Facebook) sign-in, so createProfileStep records the real
  // provider instead of always defaulting to 'phone'.
  provider?: string;
}

export interface CompleteOAuthProfileData {
  name: string;
  email: string;
  city: string;
  role: 'customer' | 'worker';
  serviceType?: string;
  provider: 'google' | 'facebook' | 'email';
}

// OTP Result types
export interface PhoneOtpResult {
  success: boolean;
  needsProfile: boolean;
  userId: string;
  phone?: string;
  email?: string;
}

export interface EmailOtpResult {
  success: boolean;
  needsProfile: boolean;
  userId: string;
  provider?: string;
  name?: string;
  email?: string;
}

export interface SignUpResult {
  email: string;
  needsVerification: boolean;
}

export interface OAuthResult {
  success: boolean;
  cancelled?: boolean;
  needsProfile?: boolean;
  userId?: string;
  name?: string;
  email?: string;
  provider?: string;
}

// Individual provider APIs
export interface CoreAuthAPI {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<{ success: boolean; mode: 'deleted' | 'anonymized' }>;
  fetchProfile: (userId: string) => Promise<void>;
}

export interface PhoneAuthAPI {
  sendPhoneOtp: (phone: string) => Promise<string>;
  verifyPhoneOtp: (phone: string, token: string) => Promise<PhoneOtpResult>;
  sendEmailOtp: (email: string) => Promise<string>;
  verifyEmailOtp: (email: string, token: string) => Promise<EmailOtpResult>;
  signUpWithEmail: (email: string, password: string, name: string, role: 'customer' | 'worker', serviceType: string | undefined, city: string | undefined) => Promise<SignUpResult>;
  resendSignupOtp: (email: string) => Promise<void>;
  verifySignupOtp: (email: string, token: string) => Promise<void>;
}

export interface ProfileAPI {
  createProfileStep: (userId: string, profileData: ProfileData) => Promise<void>;
  updateProfileStep: (userId: string, profileData: Partial<Profile>) => Promise<void>;
  completeOAuthProfile: (userId: string, data: CompleteOAuthProfileData) => Promise<void>;
}

export interface OAuthAPI {
  signInWithGoogle: () => Promise<OAuthResult>;
  signInWithFacebook: () => Promise<OAuthResult>;
}

// Legacy combined API (for backward compatibility during migration)
export interface AuthContextValue extends CoreAuthAPI {
  signUp: (email: string, password: string, name: string, phone: string, role: 'customer' | 'worker', serviceType: string | undefined, city: string | undefined) => Promise<any>;
  signInWithPhone: (phone: string, password: string) => Promise<any>;
  signInWithGoogle: () => Promise<OAuthResult>;
  signInWithFacebook: () => Promise<OAuthResult>;
  sendEmailOtp: (email: string) => Promise<string>;
  verifyEmailOtp: (email: string, token: string) => Promise<EmailOtpResult>;
  signUpWithEmail: (email: string, password: string, name: string, role: 'customer' | 'worker', serviceType: string | undefined, city: string | undefined) => Promise<SignUpResult>;
  resendSignupOtp: (email: string) => Promise<void>;
  verifySignupOtp: (email: string, token: string) => Promise<void>;
  sendPhoneOtp: (phone: string) => Promise<string>;
  verifyPhoneOtp: (phone: string, token: string) => Promise<PhoneOtpResult>;
  createProfileStep: (userId: string, profileData: ProfileData) => Promise<void>;
  updateProfileStep: (userId: string, profileData: Partial<Profile>) => Promise<void>;
  completeOAuthProfile: (userId: string, data: CompleteOAuthProfileData) => Promise<void>;
}