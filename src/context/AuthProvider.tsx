// AuthProvider — Core session, user, profile state
import React, { createContext, useContext, useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { Alert, AppState, Linking } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { supabase } from '../lib/supabase';
import { registerForPushNotifications, setNotificationHandler, configureNotificationChannels, addNotificationResponseReceivedListener, getInitialNotification, getScreenFromNotification, getBookingIdFromNotification } from '../lib/notifications';
import { logSupabaseError } from '../utils/errors';
import { fetchPlatformSettings } from '../lib/settings';
import type { Profile, CoreAuthAPI } from './AuthTypes';

WebBrowser.maybeCompleteAuthSession();

const AuthContext = createContext<CoreAuthAPI | null>(null);

const STARTUP_TIMEOUT_MS = 6000;
// Default matches the fallback used elsewhere (CustomerSidebar,
// CustomerProfileScreen, CustomerBookingsScreen, WorkerProfileScreen) —
// overridden below by platform_settings.support_whatsapp so admin changes
// propagate here too.
const DEFAULT_SUPPORT_WHATSAPP = '923706325098';

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const isMounted = useRef(true);
  const profileFetched = useRef(false);
  const startupTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Safety timeout
  const startSafetyTimer = useCallback(() => {
    if (startupTimer.current) clearTimeout(startupTimer.current);
    startupTimer.current = setTimeout(() => {
      if (isMounted.current) {
        logSupabaseError({ message: 'Startup timeout — loading force-cleared after 6s' }, 'AuthProvider startup');
        setLoading(false);
      }
    }, STARTUP_TIMEOUT_MS);
  }, []);

  const clearSafetyTimer = useCallback(() => {
    if (startupTimer.current) clearTimeout(startupTimer.current);
  }, []);

  const fetchProfile = useCallback(async (userId: string) => {
    if (profileFetched.current) return;
    profileFetched.current = true;
    try {
      const { data: rows, error } = await supabase.rpc('get_my_profile');
      const data = rows?.[0] || null;

      if (!isMounted.current) return;
      clearSafetyTimer();

      if (error) {
        logSupabaseError(error, 'fetchProfile');
        profileFetched.current = false;
        setProfile(null);
        setUser(null);
        setLoading(false);
        supabase.auth.signOut().catch((e) => logSupabaseError({ message: e?.message }, 'fetchProfile: error-recovery signOut'));
        Alert.alert('Dastaar', 'Profile load nahi ho saka. Dobara login karein.');
        return;
      }

      // Ban enforcement
      if (data?.is_suspended) {
        profileFetched.current = false;
        setProfile(null);
        setUser(null);
        setLoading(false);
        if (data.role === 'worker') {
          supabase.from('profiles').update({ is_available: false }).eq('id', data.id)
            .then(undefined, (e) => logSupabaseError({ message: e?.message }, 'fetchProfile: banned worker offline'));
        }
        supabase.auth.signOut().catch((e) => logSupabaseError({ message: e?.message }, 'fetchProfile: banned signOut'));
        const settings = await fetchPlatformSettings();
        const supportWhatsapp = settings?.support_whatsapp || DEFAULT_SUPPORT_WHATSAPP;
        Alert.alert('Account Suspended', `Aapka account suspend kar diya gaya hai. Madad ke liye WhatsApp karein: ${supportWhatsapp}`);
        return;
      }

      setProfile(data);
      setLoading(false);

      if (data?.id) {
        registerForPushNotifications(data.id).catch((e) => logSupabaseError({ message: e?.message }, 'registerForPushNotifications'));
      }
    } catch (e: unknown) {
      logSupabaseError({ message: (e as Error)?.message }, 'fetchProfile exception');
      if (isMounted.current) {
        clearSafetyTimer();
        setLoading(false);
      }
    }
  }, [clearSafetyTimer]);

  const fetchProfileExternal = useCallback(async (userId: string) => {
    profileFetched.current = false;
    await fetchProfile(userId);
  }, [fetchProfile]);

  // Push token registration on foreground (if missing)
  // BUG FIX: this used to call the internal `fetchProfile` directly, but
  // its `profileFetched` guard stays true forever after the first
  // successful load — so this call was a permanent silent no-op and the
  // profile (with the freshly-registered push_token) never actually got
  // refreshed here. Using fetchProfileExternal (which resets the guard
  // first) makes the refetch actually happen.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && user?.id && profile && !profile.push_token) {
        registerForPushNotifications(user.id)
          .then((token) => {
            if (token) fetchProfileExternal(user.id);
          })
          .catch((e) => logSupabaseError({ message: e?.message }, 'registerForPushNotifications: foreground retry'));
      }
    });
    return () => subscription.remove();
  }, [user?.id, profile?.push_token, fetchProfileExternal]);

  useEffect(() => {
    isMounted.current = true;
    profileFetched.current = false;
    startSafetyTimer();

    // Set up notification handler and channels
    setNotificationHandler();
    configureNotificationChannels().catch((e) =>
      logSupabaseError({ message: e?.message }, 'configureNotificationChannels')
    );

    // Handle notification response when app is opened from a notification (background/killed)
    const responseListener = addNotificationResponseReceivedListener((response) => {
      const screen = getScreenFromNotification(response.notification);
      const bookingId = getBookingIdFromNotification(response.notification);

      if (screen && bookingId) {
        // Store the navigation intent for the navigation container to pick up
        // We use Linking to trigger a deep link that the navigation can handle
        const url = `zariya://${screen.toLowerCase()}?bookingId=${bookingId}`;
        Linking.openURL(url).catch((e) =>
          logSupabaseError({ message: e?.message }, 'notification: deep link navigation')
        );
      }
    });

    // Check if app was launched from a notification (cold start)
    getInitialNotification().then((response) => {
      if (response && isMounted.current) {
        const screen = getScreenFromNotification(response.notification);
        const bookingId = getBookingIdFromNotification(response.notification);
        if (screen && bookingId) {
          const url = `zariya://${screen.toLowerCase()}?bookingId=${bookingId}`;
          Linking.openURL(url).catch((e) =>
            logSupabaseError({ message: e?.message }, 'notification: initial deep link navigation')
          );
        }
      }
    }).catch((e) =>
      logSupabaseError({ message: e?.message }, 'getInitialNotification')
    );

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!isMounted.current) return;

      setUser(session?.user ?? null);

      if (session?.user) {
        fetchProfile(session.user.id);
      } else {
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
      responseListener.remove();
    };
  }, [fetchProfile, startSafetyTimer, clearSafetyTimer]);

  // Core signOut
  const signOut = useCallback(async () => {
    profileFetched.current = false;
    setProfile(null);
    setUser(null);

    if (profile?.role === 'worker' && profile?.id) {
      supabase.from('profiles').update({ is_available: false }).eq('id', profile.id)
        .then(undefined, (e) => logSupabaseError({ message: e?.message }, 'signOut: worker offline'));
    }

    supabase.auth.signOut().catch((e) => logSupabaseError({ message: e?.message }, 'signOut'));
  }, [profile]);

  // Self-service account deletion — calls the delete-my-account edge
  // function (server-side, deletes/anonymizes based on booking history —
  // see that function for details), then clears the local session so the
  // app navigates back to AuthStack, same as signOut(). Throws on failure
  // so the caller (Delete Account modal) can show the error.
  const deleteAccount = useCallback(async () => {
    const { data, error } = await supabase.functions.invoke('delete-my-account');
    if (error) {
      logSupabaseError({ message: error.message }, 'deleteAccount');
      throw error;
    }
    if (data?.error) {
      throw new Error(data.error);
    }

    profileFetched.current = false;
    setProfile(null);
    setUser(null);
    await supabase.auth.signOut().catch((e) => logSupabaseError({ message: e?.message }, 'deleteAccount: local signOut'));

    return data;
  }, []);

  const value = useMemo<CoreAuthAPI>(() => ({
    user,
    profile,
    loading,
    signOut,
    deleteAccount,
    fetchProfile: fetchProfileExternal,
  }), [user, profile, loading, signOut, deleteAccount, fetchProfileExternal]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useCoreAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useCoreAuth must be used within AuthProvider');
  return ctx;
};