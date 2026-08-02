// OAuthProvider — Google & Facebook OAuth
import React, { createContext, useContext, useCallback, useRef, useEffect, useMemo } from 'react';
import * as WebBrowser from 'expo-web-browser';
import { supabase } from '../lib/supabase';
import { logSupabaseError } from '../utils/errors';
import type { OAuthAPI, OAuthResult } from './AuthTypes';
import { useProfile } from './ProfileProvider';

WebBrowser.maybeCompleteAuthSession();

const OAUTH_REDIRECT_URI = 'zariya://google-auth';

const OAuthContext = createContext<OAuthAPI | null>(null);

export const OAuthProvider = ({ children }: { children: React.ReactNode }) => {
  const { completeOAuthProfile } = useProfile();

  const _signInWithOAuthProvider = useCallback(async (provider: 'google' | 'facebook'): Promise<OAuthResult> => {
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

      const result = await WebBrowser.openAuthSessionAsync(data.url, OAUTH_REDIRECT_URI);

      if (result.type !== 'success' || !result.url) {
        return { success: false, cancelled: true };
      }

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
        await new Promise<void>(resolve => setTimeout(resolve, 1500));
        const { data: retryData } = await supabase.auth.getSession();
        authUser = retryData?.session?.user;
        if (!authUser) throw new Error(`${provider === 'google' ? 'Google' : 'Facebook'} login ke baad session nahi mili`);
      }

      return await handleOAuthUser(authUser, provider);
    } catch (e) {
      logSupabaseError({ message: (e as Error).message }, `${provider} sign-in`);
      throw e;
    }
  }, [completeOAuthProfile]);

  const handleOAuthUser = useCallback(async (authUser: { id: string; email?: string; user_metadata?: { full_name?: string; name?: string } }, provider: 'google' | 'facebook'): Promise<OAuthResult> => {
    const { data: existingProfile } = await supabase
      .from('profiles')
      .select('id, role')
      .eq('id', authUser.id)
      .maybeSingle();

    if (existingProfile) {
      // BUG FIX: this used to also call `await fetchProfile(authUser.id)`
      // here — redundant. The setSession()/getSession() calls above
      // already fire Supabase's onAuthStateChange listener, which
      // (AuthProvider.tsx) independently triggers its own fetchProfile.
      // Calling it again here forced a second concurrent RPC request right
      // at login time, doubling network load exactly when the app is most
      // likely to hit a slow-network edge case. RootNavigation reacts to
      // the profile state as soon as the automatic fetch resolves — no
      // explicit call needed.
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
  }, []);

  const signInWithGoogle = useCallback(() => _signInWithOAuthProvider('google'), [_signInWithOAuthProvider]);
  const signInWithFacebook = useCallback(() => _signInWithOAuthProvider('facebook'), [_signInWithOAuthProvider]);

  const value = useMemo(() => ({
    signInWithGoogle,
    signInWithFacebook,
  }), [signInWithGoogle, signInWithFacebook]);

  return (
    <OAuthContext.Provider value={value}>
      {children}
    </OAuthContext.Provider>
  );
};

export const useOAuth = () => {
  const ctx = useContext(OAuthContext);
  if (!ctx) throw new Error('useOAuth must be used within OAuthProvider');
  return ctx;
};