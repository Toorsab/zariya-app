// ProfileProvider — Profile CRUD operations
import React, { createContext, useContext, useCallback, useMemo } from 'react';
import { supabase } from '../lib/supabase';
import type { ProfileAPI, Profile, ProfileData, CompleteOAuthProfileData } from './AuthTypes';
import { useCoreAuth } from './AuthProvider';

const ProfileContext = createContext<ProfileAPI | null>(null);

export const ProfileProvider = ({ children }: { children: React.ReactNode }) => {
  const { fetchProfile } = useCoreAuth();

  const createProfileStep = useCallback(async (userId: string, profileData: ProfileData) => {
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
      show_phone: !!profileData.phone,
      // Defaults to 'phone' for the original phone-signup wizard; workers
      // who reach this same wizard after Google/Facebook OAuth (see
      // CompleteProfileScreen) pass their real provider through instead.
      auth_provider: profileData.provider || 'phone',
    });
    if (error) throw error;
    await fetchProfile(userId);
  }, [fetchProfile]);

  const updateProfileStep = useCallback(async (userId: string, profileData: Partial<Profile>) => {
    const { error } = await supabase.from('profiles').update(profileData).eq('id', userId);
    if (error) throw error;
    await fetchProfile(userId);
  }, [fetchProfile]);

  const completeOAuthProfile = useCallback(async (userId: string, data: CompleteOAuthProfileData) => {
    const { error } = await supabase.from('profiles').insert({
      id: userId,
      name: (data.name || '').trim(),
      email: data.email || null,
      phone: null,
      role: data.role,
      service_type: data.role === 'worker' ? data.serviceType : null,
      is_available: false,
      is_verified: false,
      city: data.city,
      auto_assign_enabled: false,
      show_phone: false,
      auth_provider: data.provider,
    });
    if (error) throw error;
    await fetchProfile(userId);
  }, [fetchProfile]);

  const value = useMemo(() => ({
    createProfileStep,
    updateProfileStep,
    completeOAuthProfile,
  }), [createProfileStep, updateProfileStep, completeOAuthProfile]);

  return (
    <ProfileContext.Provider value={value}>
      {children}
    </ProfileContext.Provider>
  );
};

export const useProfile = () => {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error('useProfile must be used within ProfileProvider');
  return ctx;
};