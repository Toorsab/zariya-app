import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { renderHook, act } from '@testing-library/react';

// Hoisted mocks
const mockSupabase = vi.hoisted(() => ({
  auth: {
    getSession: vi.fn(),
    onAuthStateChange: vi.fn(),
    signInWithPassword: vi.fn(),
    signUp: vi.fn(),
    signOut: vi.fn(),
    resetPasswordForEmail: vi.fn(),
    updateUser: vi.fn(),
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
  Linking: {
    openURL: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('expo-web-browser', () => ({
  maybeCompleteAuthSession: vi.fn(),
}));

// Import after mocks
import { AuthProvider, useCoreAuth } from '../context/AuthProvider';

describe('AuthProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSupabase.auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
    mockSupabase.auth.onAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });
  });

  afterEach(() => {
    vi.resetModules();
  });

  it('provides initial loading state', async () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <AuthProvider>{children}</AuthProvider>
    );

    const { result } = renderHook(() => useCoreAuth(), { wrapper });

    expect(result.current.loading).toBe(true);
    expect(result.current.user).toBeNull();
    expect(result.current.profile).toBeNull();
  });

  it('handles signOut correctly', async () => {
    mockSupabase.auth.signOut.mockResolvedValue({ error: null });
    mockSupabase.from.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn(),
      maybeSingle: vi.fn(),
      insert: vi.fn().mockReturnThis(),
      update: vi.fn().mockReturnThis(),
      delete: vi.fn().mockReturnThis(),
    });

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <AuthProvider>{children}</AuthProvider>
    );

    const { result } = renderHook(() => useCoreAuth(), { wrapper });

    // Wait for initial load to complete
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 100));
    });

    await act(async () => {
      await result.current.signOut();
    });

    expect(mockSupabase.auth.signOut).toHaveBeenCalled();
  });

  it('fetches profile via fetchProfile', async () => {
    const mockProfile = {
      id: 'test-user-id',
      name: 'Test User',
      role: 'customer',
      email: 'test@example.com',
      phone: '03001234567',
    };

    mockSupabase.rpc.mockResolvedValue({ data: [mockProfile], error: null });

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <AuthProvider>{children}</AuthProvider>
    );

    const { result } = renderHook(() => useCoreAuth(), { wrapper });

    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 100));
    });

    await act(async () => {
      await result.current.fetchProfile('test-user-id');
    });

    expect(mockSupabase.rpc).toHaveBeenCalledWith('get_my_profile');
  });

  it('handles auth state change on sign in', async () => {
    const mockUser = { id: 'test-user-id', email: 'test@example.com' };
    const mockProfile = { id: 'test-user-id', name: 'Test User', role: 'customer' };

    mockSupabase.rpc.mockResolvedValue({ data: [mockProfile], error: null });

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <AuthProvider>{children}</AuthProvider>
    );

    const { result } = renderHook(() => useCoreAuth(), { wrapper });

    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 100));
    });

    // Simulate auth state change
    const onAuthStateChangeCallback = mockSupabase.auth.onAuthStateChange.mock.calls[0][0];
    act(() => {
      onAuthStateChangeCallback('SIGNED_IN', { user: mockUser });
    });

    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 100));
    });

    expect(result.current.user?.id).toBe('test-user-id');
  });

  it('clears user and profile on sign out', async () => {
    const mockUser = { id: 'test-user-id', email: 'test@example.com' };
    const mockProfile = { id: 'test-user-id', name: 'Test User', role: 'customer' };

    mockSupabase.rpc.mockResolvedValue({ data: [mockProfile], error: null });

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <AuthProvider>{children}</AuthProvider>
    );

    const { result } = renderHook(() => useCoreAuth(), { wrapper });

    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 100));
    });

    const onAuthStateChangeCallback = mockSupabase.auth.onAuthStateChange.mock.calls[0][0];
    act(() => {
      onAuthStateChangeCallback('SIGNED_IN', { user: mockUser });
    });

    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 100));
    });

    expect(result.current.user?.id).toBe('test-user-id');

    // Now sign out
    act(() => {
      onAuthStateChangeCallback('SIGNED_OUT', { user: null });
    });

    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 100));
    });

    expect(result.current.user).toBeNull();
    expect(result.current.profile).toBeNull();
  });

  it('handles suspended user by signing out', async () => {
    const mockUser = { id: 'suspended-user', email: 'suspended@example.com' };
    const mockSuspendedProfile = {
      id: 'suspended-user',
      name: 'Suspended User',
      role: 'worker',
      is_suspended: true,
    };

    mockSupabase.rpc.mockResolvedValue({ data: [mockSuspendedProfile], error: null });
    mockSupabase.from.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn(),
      maybeSingle: vi.fn(),
      insert: vi.fn().mockReturnThis(),
      update: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue(Promise.resolve({ error: null })),
      }),
      delete: vi.fn().mockReturnThis(),
    });
    mockSupabase.auth.signOut.mockResolvedValue({ error: null });

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <AuthProvider>{children}</AuthProvider>
    );

    const { result } = renderHook(() => useCoreAuth(), { wrapper });

    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 100));
    });

    const onAuthStateChangeCallback = mockSupabase.auth.onAuthStateChange.mock.calls[0][0];
    act(() => {
      onAuthStateChangeCallback('SIGNED_IN', { user: mockUser });
    });

    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 100));
    });

    expect(result.current.user).toBeNull();
    expect(mockSupabase.auth.signOut).toHaveBeenCalled();
  });

  it('handles profile fetch error gracefully', async () => {
    mockSupabase.rpc.mockResolvedValue({ data: null, error: { message: 'Profile not found' } });
    mockSupabase.auth.signOut.mockResolvedValue({ error: null });

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <AuthProvider>{children}</AuthProvider>
    );

    const { result } = renderHook(() => useCoreAuth(), { wrapper });

    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 100));
    });

    const onAuthStateChangeCallback = mockSupabase.auth.onAuthStateChange.mock.calls[0][0];
    act(() => {
      onAuthStateChangeCallback('SIGNED_IN', { user: { id: 'error-user', email: 'error@example.com' } });
    });

    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 100));
    });

    expect(result.current.user).toBeNull();
    expect(result.current.profile).toBeNull();
  });
});