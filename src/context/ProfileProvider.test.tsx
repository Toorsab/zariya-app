import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { renderHook, act } from '@testing-library/react';

// Hoisted mocks
const mockSupabase = vi.hoisted(() => ({
  auth: {
    getSession: vi.fn(),
    onAuthStateChange: vi.fn(),
    signOut: vi.fn(),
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

vi.mock('expo-web-browser', () => ({
  maybeCompleteAuthSession: vi.fn(),
}));

// Import after mocks
import { AuthProvider, useCoreAuth } from '../context/AuthProvider';
import { PhoneAuthProvider, usePhoneAuth } from '../context/PhoneAuthProvider';
import { ProfileProvider, useProfile } from '../context/ProfileProvider';

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <AuthProvider>
    <PhoneAuthProvider>
      <ProfileProvider>
        {children}
      </ProfileProvider>
    </PhoneAuthProvider>
  </AuthProvider>
);

describe('ProfileProvider', () => {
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

  describe('createProfileStep', () => {
    it('creates profile with all fields including verification_status based on CNIC', async () => {
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn(),
        maybeSingle: vi.fn(),
        insert: vi.fn().mockReturnThis(),
        update: vi.fn().mockReturnThis(),
        delete: vi.fn().mockReturnThis(),
      });
      mockSupabase.rpc.mockResolvedValue({ data: [{ id: 'test-user-id', name: 'Test User' }], error: null });

      const { result } = renderHook(() => useProfile(), { wrapper });

      await act(async () => {
        await result.current.createProfileStep('test-user-id', {
          name: 'Test User',
          phone: '03001234567',
          email: 'test@example.com',
          role: 'customer',
          serviceType: undefined,
          age: 25,
          city: 'Karachi',
          cnic: '12345-1234567-1',
          cnicFrontUrl: 'https://example.com/cnic-front.jpg',
          cnicBackUrl: 'https://example.com/cnic-back.jpg',
          selfieUrl: 'https://example.com/selfie.jpg',
        });
      });

      expect(mockSupabase.from).toHaveBeenCalledWith('profiles');
      expect(mockSupabase.rpc).toHaveBeenCalledWith('get_my_profile');
    });

    it('sets verification_status to pending when CNIC is provided', async () => {
      let insertData: any = null;
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn(),
        maybeSingle: vi.fn(),
        insert: vi.fn((data: any) => {
          insertData = data;
          return { eq: vi.fn().mockResolvedValue({ error: null }) };
        }),
        update: vi.fn().mockReturnThis(),
        delete: vi.fn().mockReturnThis(),
      });
      mockSupabase.rpc.mockResolvedValue({ data: [{ id: 'test-user-id', name: 'Test User' }], error: null });

      const { result } = renderHook(() => useProfile(), { wrapper });

      await act(async () => {
        await result.current.createProfileStep('test-user-id', {
          name: 'Test User',
          phone: '03001234567',
          email: 'test@example.com',
          role: 'customer',
          age: 25,
          city: 'Karachi',
          cnic: '12345-1234567-1',
        });
      });

      expect(insertData.verification_status).toBe('pending');
    });

    it('sets verification_status to not_started when CNIC is not provided', async () => {
      let insertData: any = null;
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn(),
        maybeSingle: vi.fn(),
        insert: vi.fn((data: any) => {
          insertData = data;
          return { eq: vi.fn().mockResolvedValue({ error: null }) };
        }),
        update: vi.fn().mockReturnThis(),
        delete: vi.fn().mockReturnThis(),
      });
      mockSupabase.rpc.mockResolvedValue({ data: [{ id: 'test-user-id', name: 'Test User' }], error: null });

      const { result } = renderHook(() => useProfile(), { wrapper });

      await act(async () => {
        await result.current.createProfileStep('test-user-id', {
          name: 'Test User',
          phone: '03001234567',
          email: 'test@example.com',
          role: 'customer',
          age: 25,
          city: 'Karachi',
        });
      });

      expect(insertData.verification_status).toBe('not_started');
    });

    it('sets auth_provider to phone by default', async () => {
      let insertData: any = null;
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn(),
        maybeSingle: vi.fn(),
        insert: vi.fn((data: any) => {
          insertData = data;
          return { eq: vi.fn().mockResolvedValue({ error: null }) };
        }),
        update: vi.fn().mockReturnThis(),
        delete: vi.fn().mockReturnThis(),
      });
      mockSupabase.rpc.mockResolvedValue({ data: [{ id: 'test-user-id', name: 'Test User' }], error: null });

      const { result } = renderHook(() => useProfile(), { wrapper });

      await act(async () => {
        await result.current.createProfileStep('test-user-id', {
          name: 'Test User',
          phone: '03001234567',
          email: 'test@example.com',
          role: 'customer',
          age: 25,
          city: 'Karachi',
        });
      });

      expect(insertData.auth_provider).toBe('phone');
    });

    it('handles profile creation error', async () => {
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn(),
        maybeSingle: vi.fn(),
        insert: vi.fn().mockResolvedValue({ data: null, error: { message: 'Profile creation failed' } }),
        update: vi.fn().mockReturnThis(),
        delete: vi.fn().mockReturnThis(),
      });

      const { result } = renderHook(() => useProfile(), { wrapper });

      await expect(result.current.createProfileStep('test-user-id', {
        name: 'Test User',
        phone: '03001234567',
        email: 'test@example.com',
        role: 'customer',
        age: 25,
        city: 'Karachi',
      })).rejects.toThrow('Profile creation failed');
    });
  });

  describe('updateProfileStep', () => {
    it('updates profile with partial data', async () => {
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockResolvedValue({ error: null }),
        single: vi.fn(),
        maybeSingle: vi.fn(),
        insert: vi.fn().mockReturnThis(),
        update: vi.fn().mockReturnThis(),
        delete: vi.fn().mockReturnThis(),
      });
      mockSupabase.rpc.mockResolvedValue({ data: [{ id: 'test-user-id', name: 'Updated Name' }], error: null });

      const { result } = renderHook(() => useProfile(), { wrapper });

      await act(async () => {
        await result.current.updateProfileStep('test-user-id', { name: 'Updated Name', city: 'Lahore' });
      });

      expect(mockSupabase.from).toHaveBeenCalledWith('profiles');
      expect(mockSupabase.rpc).toHaveBeenCalledWith('get_my_profile');
    });

    it('handles profile update error', async () => {
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockResolvedValue({ error: { message: 'Update failed' } }),
        single: vi.fn(),
        maybeSingle: vi.fn(),
        insert: vi.fn().mockReturnThis(),
        update: vi.fn().mockReturnThis(),
        delete: vi.fn().mockReturnThis(),
      });

      const { result } = renderHook(() => useProfile(), { wrapper });

      await expect(result.current.updateProfileStep('test-user-id', { name: 'Updated Name' })).rejects.toThrow('Update failed');
    });
  });

  describe('completeOAuthProfile', () => {
    it('creates OAuth profile with provider info', async () => {
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn(),
        maybeSingle: vi.fn(),
        insert: vi.fn().mockReturnThis(),
        update: vi.fn().mockReturnThis(),
        delete: vi.fn().mockReturnThis(),
      });
      mockSupabase.rpc.mockResolvedValue({ data: [{ id: 'oauth-user-id', name: 'OAuth User' }], error: null });

      const { result } = renderHook(() => useProfile(), { wrapper });

      await act(async () => {
        await result.current.completeOAuthProfile('oauth-user-id', {
          name: 'OAuth User',
          email: 'oauth@example.com',
          city: 'Islamabad',
          role: 'worker',
          serviceType: 'plumbing',
          provider: 'google',
        });
      });

      expect(mockSupabase.from).toHaveBeenCalledWith('profiles');
      expect(mockSupabase.rpc).toHaveBeenCalledWith('get_my_profile');
    });

    it('sets auth_provider to google', async () => {
      let insertData: any = null;
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn(),
        maybeSingle: vi.fn(),
        insert: vi.fn((data: any) => {
          insertData = data;
          return { eq: vi.fn().mockResolvedValue({ error: null }) };
        }),
        update: vi.fn().mockReturnThis(),
        delete: vi.fn().mockReturnThis(),
      });
      mockSupabase.rpc.mockResolvedValue({ data: [{ id: 'oauth-user-id', name: 'OAuth User' }], error: null });

      const { result } = renderHook(() => useProfile(), { wrapper });

      await act(async () => {
        await result.current.completeOAuthProfile('oauth-user-id', {
          name: 'OAuth User',
          email: 'oauth@example.com',
          city: 'Islamabad',
          role: 'worker',
          serviceType: 'plumbing',
          provider: 'google',
        });
      });

      expect(insertData.auth_provider).toBe('google');
    });

    it('sets auth_provider to facebook', async () => {
      let insertData: any = null;
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn(),
        maybeSingle: vi.fn(),
        insert: vi.fn((data: any) => {
          insertData = data;
          return { eq: vi.fn().mockResolvedValue({ error: null }) };
        }),
        update: vi.fn().mockReturnThis(),
        delete: vi.fn().mockReturnThis(),
      });
      mockSupabase.rpc.mockResolvedValue({ data: [{ id: 'oauth-user-id', name: 'OAuth User' }], error: null });

      const { result } = renderHook(() => useProfile(), { wrapper });

      await act(async () => {
        await result.current.completeOAuthProfile('oauth-user-id', {
          name: 'OAuth User',
          email: 'oauth@example.com',
          city: 'Islamabad',
          role: 'worker',
          serviceType: 'plumbing',
          provider: 'facebook',
        });
      });

      expect(insertData.auth_provider).toBe('facebook');
    });

    it('sets auth_provider to email', async () => {
      let insertData: any = null;
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn(),
        maybeSingle: vi.fn(),
        insert: vi.fn((data: any) => {
          insertData = data;
          return { eq: vi.fn().mockResolvedValue({ error: null }) };
        }),
        update: vi.fn().mockReturnThis(),
        delete: vi.fn().mockReturnThis(),
      });
      mockSupabase.rpc.mockResolvedValue({ data: [{ id: 'oauth-user-id', name: 'OAuth User' }], error: null });

      const { result } = renderHook(() => useProfile(), { wrapper });

      await act(async () => {
        await result.current.completeOAuthProfile('oauth-user-id', {
          name: 'OAuth User',
          email: 'oauth@example.com',
          city: 'Islamabad',
          role: 'worker',
          serviceType: 'plumbing',
          provider: 'email',
        });
      });

      expect(insertData.auth_provider).toBe('email');
    });

    it('handles OAuth profile creation error', async () => {
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn(),
        maybeSingle: vi.fn(),
        insert: vi.fn().mockResolvedValue({ data: null, error: { message: 'OAuth profile creation failed' } }),
        update: vi.fn().mockReturnThis(),
        delete: vi.fn().mockReturnThis(),
      });

      const { result } = renderHook(() => useProfile(), { wrapper });

      await expect(result.current.completeOAuthProfile('oauth-user-id', {
        name: 'OAuth User',
        email: 'oauth@example.com',
        city: 'Islamabad',
        role: 'worker',
        serviceType: 'plumbing',
        provider: 'google',
      })).rejects.toThrow('OAuth profile creation failed');
    });
  });
});