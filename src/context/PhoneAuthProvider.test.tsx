import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { renderHook, act } from '@testing-library/react';

// Hoisted mocks
const mockSupabase = vi.hoisted(() => ({
  auth: {
    getSession: vi.fn(),
    onAuthStateChange: vi.fn(),
    signInWithOtp: vi.fn(),
    verifyOtp: vi.fn(),
    signUp: vi.fn(),
    resend: vi.fn(),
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

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <AuthProvider>
    <PhoneAuthProvider>
      {children}
    </PhoneAuthProvider>
  </AuthProvider>
);

describe('PhoneAuthProvider', () => {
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

  describe('sendPhoneOtp', () => {
    it('validates phone number format - throws for invalid format', async () => {
      const { result } = renderHook(() => usePhoneAuth(), { wrapper });

      await expect(result.current.sendPhoneOtp('0300123456')).rejects.toThrow('Phone number 03 se shuru aur 11 digits ka hona chahiye');
    });

    it('validates phone number format - throws for empty string', async () => {
      const { result } = renderHook(() => usePhoneAuth(), { wrapper });

      await expect(result.current.sendPhoneOtp('')).rejects.toThrow('Phone number 03 se shuru aur 11 digits ka hona chahiye');
    });

    it('sends OTP for valid phone number', async () => {
      mockSupabase.auth.signInWithOtp.mockResolvedValue({ data: {}, error: null });

      const { result } = renderHook(() => usePhoneAuth(), { wrapper });

      await act(async () => {
        const phone = await result.current.sendPhoneOtp('03001234567');
        expect(phone).toBe('03001234567');
      });

      expect(mockSupabase.auth.signInWithOtp).toHaveBeenCalledWith({
        phone: '03001234567',
        options: { shouldCreateUser: true },
      });
    });

    it('trims phone number before sending', async () => {
      mockSupabase.auth.signInWithOtp.mockResolvedValue({ data: {}, error: null });

      const { result } = renderHook(() => usePhoneAuth(), { wrapper });

      await act(async () => {
        const phone = await result.current.sendPhoneOtp(' 03001234567 ');
        expect(phone).toBe('03001234567');
      });
    });
  });

  describe('verifyPhoneOtp', () => {
    it('returns needsProfile: false for existing user', async () => {
      mockSupabase.auth.verifyOtp.mockResolvedValue({
        data: { user: { id: 'existing-user-id' } },
        error: null,
      });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn(),
        maybeSingle: vi.fn().mockResolvedValue({ data: { id: 'existing-user-id', role: 'customer' }, error: null }),
        insert: vi.fn().mockReturnThis(),
        update: vi.fn().mockReturnThis(),
        delete: vi.fn().mockReturnThis(),
      });
      mockSupabase.rpc.mockResolvedValue({ data: [{ id: 'existing-user-id', name: 'Existing User' }], error: null });

      const { result } = renderHook(() => usePhoneAuth(), { wrapper });

      await act(async () => {
        const otpResult = await result.current.verifyPhoneOtp('03001234567', '123456');
        expect(otpResult.success).toBe(true);
        expect(otpResult.needsProfile).toBe(false);
        expect(otpResult.userId).toBe('existing-user-id');
      });
    });

    it('returns needsProfile: true for new user with auto email', async () => {
      mockSupabase.auth.verifyOtp.mockResolvedValue({
        data: { user: { id: 'new-user-id' } },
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

      const { result } = renderHook(() => usePhoneAuth(), { wrapper });

      await act(async () => {
        const otpResult = await result.current.verifyPhoneOtp('03001234567', '123456');
        expect(otpResult.success).toBe(true);
        expect(otpResult.needsProfile).toBe(true);
        expect(otpResult.userId).toBe('new-user-id');
        expect(otpResult.phone).toBe('03001234567');
        expect(otpResult.email).toBe('03001234567@zariya.app');
      });
    });

    it('throws error when OTP verification fails', async () => {
      mockSupabase.auth.verifyOtp.mockResolvedValue({
        data: { user: null },
        error: { message: 'Invalid OTP' },
      });

      const { result } = renderHook(() => usePhoneAuth(), { wrapper });

      await expect(result.current.verifyPhoneOtp('03001234567', 'wrong')).rejects.toThrow('Invalid OTP');
    });

    it('throws error when no user returned after verification', async () => {
      mockSupabase.auth.verifyOtp.mockResolvedValue({
        data: { user: null },
        error: null,
      });

      const { result } = renderHook(() => usePhoneAuth(), { wrapper });

      await expect(result.current.verifyPhoneOtp('03001234567', '123456')).rejects.toThrow('Verification ke baad user nahi mila');
    });
  });

  describe('sendEmailOtp', () => {
    it('sends email OTP successfully', async () => {
      mockSupabase.auth.signInWithOtp.mockResolvedValue({ data: {}, error: null });

      const { result } = renderHook(() => usePhoneAuth(), { wrapper });

      await act(async () => {
        const email = await result.current.sendEmailOtp('test@example.com');
        expect(email).toBe('test@example.com');
      });

      expect(mockSupabase.auth.signInWithOtp).toHaveBeenCalledWith({
        email: 'test@example.com',
        options: { shouldCreateUser: true },
      });
    });

    it('trims and lowercases email', async () => {
      mockSupabase.auth.signInWithOtp.mockResolvedValue({ data: {}, error: null });

      const { result } = renderHook(() => usePhoneAuth(), { wrapper });

      await act(async () => {
        const email = await result.current.sendEmailOtp('  TEST@EXAMPLE.COM ');
        expect(email).toBe('test@example.com');
      });
    });
  });

  describe('verifyEmailOtp', () => {
    it('verifies email OTP for existing user', async () => {
      mockSupabase.auth.verifyOtp.mockResolvedValue({
        data: { user: { id: 'existing-email-user', email: 'test@example.com' } },
        error: null,
      });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn(),
        maybeSingle: vi.fn().mockResolvedValue({ data: { id: 'existing-email-user', role: 'customer' }, error: null }),
        insert: vi.fn().mockReturnThis(),
        update: vi.fn().mockReturnThis(),
        delete: vi.fn().mockReturnThis(),
      });
      mockSupabase.rpc.mockResolvedValue({ data: [{ id: 'existing-email-user', name: 'Email User' }], error: null });

      const { result } = renderHook(() => usePhoneAuth(), { wrapper });

      await act(async () => {
        const otpResult = await result.current.verifyEmailOtp('test@example.com', '123456');
        expect(otpResult.success).toBe(true);
        expect(otpResult.needsProfile).toBe(false);
        expect(otpResult.userId).toBe('existing-email-user');
      });
    });

    it('verifies email OTP for new user with user metadata', async () => {
      mockSupabase.auth.verifyOtp.mockResolvedValue({
        data: { user: { id: 'new-email-user', email: 'new@example.com', user_metadata: { full_name: 'New User' } } },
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

      const { result } = renderHook(() => usePhoneAuth(), { wrapper });

      await act(async () => {
        const otpResult = await result.current.verifyEmailOtp('new@example.com', '123456');
        expect(otpResult.success).toBe(true);
        expect(otpResult.needsProfile).toBe(true);
        expect(otpResult.userId).toBe('new-email-user');
        expect(otpResult.provider).toBe('email');
        expect(otpResult.name).toBe('New User');
        expect(otpResult.email).toBe('new@example.com');
      });
    });
  });

  describe('signUpWithEmail', () => {
    it('signs up with email, password, name, role, serviceType, city', async () => {
      mockSupabase.auth.signUp.mockResolvedValue({
        data: { user: { id: 'signup-user', email: 'signup@example.com' }, session: null },
        error: null,
      });

      const { result } = renderHook(() => usePhoneAuth(), { wrapper });

      await act(async () => {
        const signUpResult = await result.current.signUpWithEmail('signup@example.com', 'password123', 'Test User', 'customer', undefined, 'Karachi');
        expect(signUpResult.email).toBe('signup@example.com');
        expect(signUpResult.needsVerification).toBe(true);
      });

      expect(mockSupabase.auth.signUp).toHaveBeenCalledWith({
        email: 'signup@example.com',
        password: 'password123',
        options: {
          data: {
            name: 'Test User',
            role: 'customer',
            service_type: null,
            city: 'Karachi',
          },
        },
      });
    });

    it('handles worker role with serviceType', async () => {
      mockSupabase.auth.signUp.mockResolvedValue({
        data: { user: { id: 'worker-user', email: 'worker@example.com' }, session: null },
        error: null,
      });

      const { result } = renderHook(() => usePhoneAuth(), { wrapper });

      await act(async () => {
        const signUpResult = await result.current.signUpWithEmail('worker@example.com', 'password123', 'Worker User', 'worker', 'plumbing', 'Lahore');
        expect(signUpResult.email).toBe('worker@example.com');
        expect(signUpResult.needsVerification).toBe(true);
      });

      expect(mockSupabase.auth.signUp).toHaveBeenCalledWith({
        email: 'worker@example.com',
        password: 'password123',
        options: {
          data: {
            name: 'Worker User',
            role: 'worker',
            service_type: 'plumbing',
            city: 'Lahore',
          },
        },
      });
    });

    it('returns needsVerification: false when session exists', async () => {
      mockSupabase.auth.signUp.mockResolvedValue({
        data: { user: { id: 'signup-user', email: 'signup@example.com' }, session: { access_token: 'token' } },
        error: null,
      });

      const { result } = renderHook(() => usePhoneAuth(), { wrapper });

      await act(async () => {
        const signUpResult = await result.current.signUpWithEmail('signup@example.com', 'password123', 'Test User', 'customer', undefined, 'Karachi');
        expect(signUpResult.needsVerification).toBe(false);
      });
    });

    it('handles signup errors', async () => {
      mockSupabase.auth.signUp.mockResolvedValue({
        data: { user: null, session: null },
        error: { message: 'Email already registered' },
      });

      const { result } = renderHook(() => usePhoneAuth(), { wrapper });

      await expect(result.current.signUpWithEmail('signup@example.com', 'password123', 'Test User', 'customer', undefined, 'Karachi')).rejects.toThrow('Email already registered');
    });
  });

  describe('resendSignupOtp', () => {
    it('resends signup OTP', async () => {
      mockSupabase.auth.resend.mockResolvedValue({ data: {}, error: null });

      const { result } = renderHook(() => usePhoneAuth(), { wrapper });

      await act(async () => {
        await result.current.resendSignupOtp('test@example.com');
      });

      expect(mockSupabase.auth.resend).toHaveBeenCalledWith({
        type: 'signup',
        email: 'test@example.com',
      });
    });

    it('trims and lowercases email', async () => {
      mockSupabase.auth.resend.mockResolvedValue({ data: {}, error: null });

      const { result } = renderHook(() => usePhoneAuth(), { wrapper });

      await act(async () => {
        await result.current.resendSignupOtp('  TEST@EXAMPLE.COM ');
      });

      expect(mockSupabase.auth.resend).toHaveBeenCalledWith({
        type: 'signup',
        email: 'test@example.com',
      });
    });
  });

  describe('verifySignupOtp', () => {
    it('verifies signup OTP and creates profile for new user', async () => {
      mockSupabase.auth.verifyOtp.mockResolvedValue({
        data: { user: { id: 'signup-user', email: 'test@example.com', user_metadata: { name: 'Test User', role: 'customer', city: 'Karachi' } } },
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
      mockSupabase.rpc.mockResolvedValue({ data: [{ id: 'signup-user', name: 'Test User' }], error: null });

      const { result } = renderHook(() => usePhoneAuth(), { wrapper });

      await act(async () => {
        await result.current.verifySignupOtp('test@example.com', '123456');
      });

      expect(mockSupabase.from).toHaveBeenCalledWith('profiles');
    });

    it('fetches profile for existing user after signup verification', async () => {
      mockSupabase.auth.verifyOtp.mockResolvedValue({
        data: { user: { id: 'existing-signup-user', email: 'test@example.com' } },
        error: null,
      });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn(),
        maybeSingle: vi.fn().mockResolvedValue({ data: { id: 'existing-signup-user', role: 'customer' }, error: null }),
        insert: vi.fn().mockReturnThis(),
        update: vi.fn().mockReturnThis(),
        delete: vi.fn().mockReturnThis(),
      });
      mockSupabase.rpc.mockResolvedValue({ data: [{ id: 'existing-signup-user', name: 'Existing' }], error: null });

      const { result } = renderHook(() => usePhoneAuth(), { wrapper });

      await act(async () => {
        await result.current.verifySignupOtp('test@example.com', '123456');
      });

      expect(mockSupabase.rpc).toHaveBeenCalledWith('get_my_profile');
    });

    it('throws error when OTP verification fails', async () => {
      mockSupabase.auth.verifyOtp.mockResolvedValue({
        data: { user: null },
        error: { message: 'Invalid OTP' },
      });

      const { result } = renderHook(() => usePhoneAuth(), { wrapper });

      await expect(result.current.verifySignupOtp('test@example.com', 'wrong')).rejects.toThrow('Invalid OTP');
    });
  });
});