import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { renderHook, act } from '@testing-library/react';

// Hoisted mocks
const mockSupabase = vi.hoisted(() => ({
  auth: {
    getSession: vi.fn(),
    onAuthStateChange: vi.fn(),
    signInWithOAuth: vi.fn(),
    signOut: vi.fn(),
    setSession: vi.fn(),
  },
  from: vi.fn(() => ({
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    single: vi.fn(),
    maybeSingle: vi.fn(),
    insert: vi.fn().mockReturnThis(),
    update: vi.fn().mockReturnThis(),
    delete: vi.fn().mockReturnThis(),
  })),
  rpc: vi.fn(),
}));

// Hoisted mock for WebBrowser
const mockWebBrowser = vi.hoisted(() => ({
  openAuthSessionAsync: vi.fn(),
  maybeCompleteAuthSession: vi.fn(),
}));

vi.mock('expo-web-browser', () => ({
  WebBrowser: mockWebBrowser,
  maybeCompleteAuthSession: mockWebBrowser.maybeCompleteAuthSession,
  openAuthSessionAsync: mockWebBrowser.openAuthSessionAsync,
}));

vi.mock('../lib/supabase', () => ({
  supabase: mockSupabase,
}));

vi.mock('../lib/notifications', () => ({
  registerForPushNotifications: vi.fn().mockResolvedValue('test-push-token'),
  setNotificationHandler: vi.fn(),
  configureNotificationChannels: vi.fn().mockResolvedValue(undefined),
  addNotificationResponseReceivedListener: vi.fn(() => ({ remove: vi.fn() })),
  getInitialNotification: vi.fn().mockResolvedValue(null),
  getScreenFromNotification: vi.fn().mockReturnValue(null),
  getBookingIdFromNotification: vi.fn().mockReturnValue(null),
}));

vi.mock('../utils/errors', () => ({
  logSupabaseError: vi.fn(),
}));

vi.mock('react-native', () => ({
  Alert: {
    alert: vi.fn(),
  },
  AppState: {
    addEventListener: vi.fn(() => ({ remove: vi.fn() })),
    removeEventListener: vi.fn(),
  },
}));

// Import after mocks
import { AuthProvider, useCoreAuth } from '../context/AuthProvider';
import { PhoneAuthProvider, usePhoneAuth } from '../context/PhoneAuthProvider';
import { ProfileProvider, useProfile } from '../context/ProfileProvider';
import { OAuthProvider, useOAuth } from '../context/OAuthProvider';

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <AuthProvider>
    <PhoneAuthProvider>
      <ProfileProvider>
        <OAuthProvider>
          {children}
        </OAuthProvider>
      </ProfileProvider>
    </PhoneAuthProvider>
  </AuthProvider>
);

describe('OAuthProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSupabase.auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
    mockSupabase.auth.onAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });
    mockSupabase.rpc.mockResolvedValue({ data: null, error: null });
  });

  afterEach(() => {
    vi.resetModules();
  });

  describe('signInWithGoogle', () => {
    it('initiates Google OAuth flow', async () => {
      mockSupabase.auth.signInWithOAuth.mockResolvedValue({
        data: { url: 'https://accounts.google.com/oauth/authorize?...' },
        error: null,
      });

      mockWebBrowser.openAuthSessionAsync.mockResolvedValue({
        type: 'success',
        url: 'zariya://google-auth#access_token=test-token&refresh_token=test-refresh',
      });

      mockSupabase.auth.setSession.mockResolvedValue({ error: null });
      mockSupabase.auth.getSession.mockResolvedValue({
        data: { session: { user: { id: 'google-user', email: 'google@example.com', user_metadata: { full_name: 'Google User' } } } },
        error: null,
      });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn(),
        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        insert: vi.fn().mockReturnThis(),
        update: vi.fn().mockReturnThis(),
        delete: vi.fn().mockReturnThis(),
      });
      mockSupabase.rpc.mockResolvedValue({ data: [{ id: 'google-user', name: 'Google User' }], error: null });

      const { result } = renderHook(() => useOAuth(), { wrapper });

      await act(async () => {
        const oauthResult = await result.current.signInWithGoogle();
        expect(oauthResult.success).toBe(true);
        expect(oauthResult.needsProfile).toBe(true);
        expect(oauthResult.userId).toBe('google-user');
        expect(oauthResult.provider).toBe('google');
        expect(oauthResult.name).toBe('Google User');
        expect(oauthResult.email).toBe('google@example.com');
      });

      expect(mockSupabase.auth.signInWithOAuth).toHaveBeenCalledWith(expect.objectContaining({
        provider: 'google',
        options: expect.objectContaining({
          redirectTo: 'zariya://google-auth',
          queryParams: { access_type: 'offline', prompt: 'consent' },
          skipBrowserRedirect: true,
        }),
      }));
    });

    it('handles cancelled Google OAuth', async () => {
      mockSupabase.auth.signInWithOAuth.mockResolvedValue({
        data: { url: 'https://accounts.google.com/oauth/authorize?...' },
        error: null,
      });

      mockWebBrowser.openAuthSessionAsync.mockResolvedValue({
        type: 'cancel',
      });

      const { result } = renderHook(() => useOAuth(), { wrapper });

      await act(async () => {
        const oauthResult = await result.current.signInWithGoogle();
        expect(oauthResult.success).toBe(false);
        expect(oauthResult.cancelled).toBe(true);
      });
    });

    it('handles Google OAuth error from Supabase', async () => {
      mockSupabase.auth.signInWithOAuth.mockResolvedValue({
        data: { url: 'https://accounts.google.com/oauth/authorize?...' },
        error: { message: 'OAuth failed' },
      });

      const { result } = renderHook(() => useOAuth(), { wrapper });

      await expect(result.current.signInWithGoogle()).rejects.toThrow('OAuth failed');
    });

    it('handles WebBrowser error', async () => {
      mockSupabase.auth.signInWithOAuth.mockResolvedValue({
        data: { url: 'https://accounts.google.com/oauth/authorize?...' },
        error: null,
      });

      mockWebBrowser.openAuthSessionAsync.mockRejectedValue(new Error('Browser error'));

      const { result } = renderHook(() => useOAuth(), { wrapper });

      await expect(result.current.signInWithGoogle()).rejects.toThrow('Browser error');
    });
  });

  describe('signInWithFacebook', () => {
    it('initiates Facebook OAuth flow', async () => {
      mockSupabase.auth.signInWithOAuth.mockResolvedValue({
        data: { url: 'https://www.facebook.com/v12.0/dialog/oauth?...' },
        error: null,
      });

      mockWebBrowser.openAuthSessionAsync.mockResolvedValue({
        type: 'success',
        url: 'zariya://google-auth#access_token=test-token&refresh_token=test-refresh',
      });

      mockSupabase.auth.setSession.mockResolvedValue({ error: null });
      mockSupabase.auth.getSession.mockResolvedValue({
        data: { session: { user: { id: 'facebook-user', email: 'facebook@example.com', user_metadata: { full_name: 'Facebook User' } } } },
        error: null,
      });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn(),
        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        insert: vi.fn().mockReturnThis(),
        update: vi.fn().mockReturnThis(),
        delete: vi.fn().mockReturnThis(),
      });
      mockSupabase.rpc.mockResolvedValue({ data: [{ id: 'facebook-user', name: 'Facebook User' }], error: null });

      const { result } = renderHook(() => useOAuth(), { wrapper });

      await act(async () => {
        const oauthResult = await result.current.signInWithFacebook();
        expect(oauthResult.success).toBe(true);
        expect(oauthResult.needsProfile).toBe(true);
        expect(oauthResult.userId).toBe('facebook-user');
        expect(oauthResult.provider).toBe('facebook');
        expect(oauthResult.name).toBe('Facebook User');
        expect(oauthResult.email).toBe('facebook@example.com');
      });

      expect(mockSupabase.auth.signInWithOAuth).toHaveBeenCalledWith(expect.objectContaining({
        provider: 'facebook',
        options: expect.objectContaining({
          redirectTo: 'zariya://google-auth',
          skipBrowserRedirect: true,
        }),
      }));
    });

    it('handles cancelled Facebook OAuth', async () => {
      mockSupabase.auth.signInWithOAuth.mockResolvedValue({
        data: { url: 'https://www.facebook.com/v12.0/dialog/oauth?...' },
        error: null,
      });

      mockWebBrowser.openAuthSessionAsync.mockResolvedValue({
        type: 'cancel',
      });

      const { result } = renderHook(() => useOAuth(), { wrapper });

      await act(async () => {
        const oauthResult = await result.current.signInWithFacebook();
        expect(oauthResult.success).toBe(false);
        expect(oauthResult.cancelled).toBe(true);
      });
    });
  });

  describe('existing user handling', () => {
    it('fetches profile for existing OAuth user', async () => {
      mockSupabase.auth.signInWithOAuth.mockResolvedValue({
        data: { url: 'https://accounts.google.com/oauth/authorize?...' },
        error: null,
      });

      mockWebBrowser.openAuthSessionAsync.mockResolvedValue({
        type: 'success',
        url: 'zariya://google-auth#access_token=test-token&refresh_token=test-refresh',
      });

      mockSupabase.auth.setSession.mockResolvedValue({ error: null });
      mockSupabase.auth.getSession.mockResolvedValue({
        data: { session: { user: { id: 'existing-oauth-user', email: 'existing@example.com' } } },
        error: null,
      });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn(),
        maybeSingle: vi.fn().mockResolvedValue({ data: { id: 'existing-oauth-user', role: 'customer' }, error: null }),
        insert: vi.fn().mockReturnThis(),
        update: vi.fn().mockReturnThis(),
        delete: vi.fn().mockReturnThis(),
      });
      mockSupabase.rpc.mockResolvedValue({ data: [{ id: 'existing-oauth-user', name: 'Existing OAuth User' }], error: null });

      const { result } = renderHook(() => useOAuth(), { wrapper });

      await act(async () => {
        const oauthResult = await result.current.signInWithGoogle();
        expect(oauthResult.success).toBe(true);
        expect(oauthResult.needsProfile).toBe(false);
        expect(oauthResult.userId).toBeUndefined();
      });
    });
  });

  describe('handleOAuthUser', () => {
    it('returns needsProfile: false for existing user', async () => {
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn(),
        maybeSingle: vi.fn().mockResolvedValue({ data: { id: 'existing-user', role: 'customer' }, error: null }),
        insert: vi.fn().mockReturnThis(),
        update: vi.fn().mockReturnThis(),
        delete: vi.fn().mockReturnThis(),
      });
      mockSupabase.rpc.mockResolvedValue({ data: [{ id: 'existing-user', name: 'Existing' }], error: null });

      const { result } = renderHook(() => useOAuth(), { wrapper });

      // We can't directly test handleOAuthUser since it's not exported
      // But we can test it through signInWithGoogle
      mockSupabase.auth.signInWithOAuth.mockResolvedValue({
        data: { url: 'https://accounts.google.com/oauth/authorize?...' },
        error: null,
      });

      mockWebBrowser.openAuthSessionAsync.mockResolvedValue({
        type: 'success',
        url: 'zariya://google-auth#access_token=test-token&refresh_token=test-refresh',
      });

      mockSupabase.auth.setSession.mockResolvedValue({ error: null });
      mockSupabase.auth.getSession.mockResolvedValue({
        data: { session: { user: { id: 'existing-user', email: 'existing@example.com' } } },
        error: null,
      });

      await act(async () => {
        const oauthResult = await result.current.signInWithGoogle();
        expect(oauthResult.success).toBe(true);
        expect(oauthResult.needsProfile).toBe(false);
      });
    });

    it('returns needsProfile: true for new user', async () => {
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn(),
        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        insert: vi.fn().mockReturnThis(),
        update: vi.fn().mockReturnThis(),
        delete: vi.fn().mockReturnThis(),
      });

      const { result } = renderHook(() => useOAuth(), { wrapper });

      mockSupabase.auth.signInWithOAuth.mockResolvedValue({
        data: { url: 'https://accounts.google.com/oauth/authorize?...' },
        error: null,
      });

      mockWebBrowser.openAuthSessionAsync.mockResolvedValue({
        type: 'success',
        url: 'zariya://google-auth#access_token=test-token&refresh_token=test-refresh',
      });

      mockSupabase.auth.setSession.mockResolvedValue({ error: null });
      mockSupabase.auth.getSession.mockResolvedValue({
        data: { session: { user: { id: 'new-user', email: 'new@example.com', user_metadata: { full_name: 'New User' } } } },
        error: null,
      });

      await act(async () => {
        const oauthResult = await result.current.signInWithGoogle();
        expect(oauthResult.success).toBe(true);
        expect(oauthResult.needsProfile).toBe(true);
        expect(oauthResult.userId).toBe('new-user');
        expect(oauthResult.name).toBe('New User');
        expect(oauthResult.email).toBe('new@example.com');
      });
    });
  });
});