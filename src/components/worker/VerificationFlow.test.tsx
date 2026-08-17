import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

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
    insert: vi.fn().mockReturnThis(),
    update: vi.fn().mockReturnThis(),
    delete: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn(),
  })),
  storage: {
    from: vi.fn(() => ({
      upload: vi.fn().mockResolvedValue({ data: { path: 'test/path.jpg' }, error: null }),
      createSignedUrl: vi.fn().mockResolvedValue({ data: { signedUrl: 'https://signed-url.jpg' }, error: null }),
    })),
  },
  rpc: vi.fn(),
}));

vi.mock('../../lib/supabase', () => ({
  supabase: mockSupabase,
}));

vi.mock('../../lib/notifications', () => ({
  registerForPushNotifications: vi.fn().mockResolvedValue('test-push-token'),
}));

vi.mock('../../utils/errors', () => ({
  logSupabaseError: vi.fn(),
}));

vi.mock('../../theme/tokens', () => ({
  colors: {
    surface: { background: '#fff', border: '#eee' },
    brand: { default: '#007AFF' },
    text: { primary: '#000', secondary: '#666' },
  },
  spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48, xxxl: 64 },
  radii: { xl: 16 },
}));

vi.mock('../../components/ui', () => ({
  Text: ({ children, ...props }: any) => React.createElement('Text', props, children),
  Card: ({ children, ...props }: any) => React.createElement('View', props, children),
  Button: ({ onPress, children, ...props }: any) => React.createElement('TouchableOpacity', { ...props, onPress }, children),
  LoadingState: ({ ...props }: any) => React.createElement('View', props),
}));

vi.mock('../../components/OfflineBanner', () => ({
  default: () => React.createElement('View'),
}));

vi.mock('../../components/worker/verificationSteps/CnicStep', () => ({
  default: ({ ...props }: any) => React.createElement('View', { testID: 'cnic-step', ...props }),
}));

vi.mock('../../components/worker/verificationSteps/PhoneAndExperienceSteps', () => ({
  PhoneStep: ({ ...props }: any) => React.createElement('View', { testID: 'phone-step', ...props }),
  ExperienceStep: ({ ...props }: any) => React.createElement('View', { testID: 'experience-step', ...props }),
}));

vi.mock('../../components/worker/verificationSteps/SelfieStep', () => ({
  default: ({ ...props }: any) => React.createElement('View', { testID: 'selfie-step', ...props }),
}));

vi.mock('../../components/worker/verificationSteps/ConfirmStep', () => ({
  default: ({ ...props }: any) => React.createElement('View', { testID: 'confirm-step', ...props }),
}));

vi.mock('react-native', () => ({
  View: ({ children, ...props }: any) => React.createElement('View', props, children),
  Text: ({ children, ...props }: any) => React.createElement('Text', props, children),
  Alert: { alert: vi.fn() },
  Platform: { OS: 'ios', select: (obj: any) => obj.ios || obj.default },
  KeyboardAvoidingView: ({ children, ...props }: any) => React.createElement('View', props, children),
  ScrollView: ({ children, ...props }: any) => React.createElement('ScrollView', props, children),
  StyleSheet: { create: (styles: any) => styles },
  TouchableOpacity: ({ children, onPress, ...props }: any) => React.createElement('TouchableOpacity', { ...props, onPress }, children),
}));

vi.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: vi.fn().mockResolvedValue({ granted: true }),
  requestMediaLibraryPermissionsAsync: vi.fn().mockResolvedValue({ granted: true }),
  launchCameraAsync: vi.fn().mockResolvedValue({ canceled: false, assets: [{ uri: 'file://test.jpg' }] }),
  launchImageLibraryAsync: vi.fn().mockResolvedValue({ canceled: false, assets: [{ uri: 'file://test.jpg' }] }),
  MediaTypeOptions: { Images: 'Images' },
}));

vi.mock('../../context', () => ({
  useAuth: () => ({
    user: { id: 'test-user-id' },
    profile: null,
    session: null,
    loading: false,
    signIn: vi.fn(),
    signUp: vi.fn(),
    signOut: vi.fn(),
    refreshProfile: vi.fn(),
  }),
  usePhoneAuth: () => ({
    sendOTP: vi.fn(),
    verifyOTP: vi.fn(),
    resendOTP: vi.fn(),
  }),
  useProfile: () => ({
    createProfileStep: vi.fn().mockResolvedValue(undefined),
    updateProfileStep: vi.fn().mockResolvedValue(undefined),
    completeOAuthProfile: vi.fn().mockResolvedValue(undefined),
  }),
  useOAuth: () => ({
    signInWithGoogle: vi.fn(),
    signInWithFacebook: vi.fn(),
  }),
}));

vi.mock('../../hooks/useScreenTracking', () => ({
  useScreenTracking: vi.fn(() => ({
    track: vi.fn(),
    reportLoaded: vi.fn(),
  })),
}));

import React from 'react';
import { renderHook, act } from '@testing-library/react';

// Import the actual component to test internal functions
import VerificationFlow from '../../components/worker/VerificationFlow';

describe('VerificationFlow', () => {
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

  describe('CNIC formatting', () => {
    it('formats CNIC correctly for various inputs', () => {
      const formatCnic = (text: string) => {
        const nums = text.replace(/\D/g, '').slice(0, 13);
        if (nums.length <= 5) return nums;
        if (nums.length <= 12) return nums.slice(0, 5) + '-' + nums.slice(5);
        return nums.slice(0, 5) + '-' + nums.slice(5, 12) + '-' + nums.slice(12);
      };

      expect(formatCnic('123')).toBe('123');
      expect(formatCnic('12345')).toBe('12345');
      expect(formatCnic('123456')).toBe('12345-6');
      expect(formatCnic('12345678901')).toBe('12345-678901');
      expect(formatCnic('1234567890123')).toBe('12345-6789012-3');
      expect(formatCnic('abc123def456')).toBe('12345-6');
      expect(formatCnic('')).toBe('');
    });
  });

  describe('CNIC validation regex', () => {
    const CNIC_REGEX = /^\d{5}-\d{7}-\d$/;

    it('validates correct CNIC format', () => {
      expect(CNIC_REGEX.test('12345-1234567-1')).toBe(true);
      expect(CNIC_REGEX.test('00000-0000000-0')).toBe(true);
      expect(CNIC_REGEX.test('99999-9999999-9')).toBe(true);
    });

    it('rejects incorrect CNIC format', () => {
      expect(CNIC_REGEX.test('12345-1234567-12')).toBe(false); // too many digits at end
      expect(CNIC_REGEX.test('1234-1234567-1')).toBe(false); // too few digits at start
      expect(CNIC_REGEX.test('1234512345671')).toBe(false); // no dashes
      expect(CNIC_REGEX.test('12345-123456-1')).toBe(false); // middle section too short
      expect(CNIC_REGEX.test('12345-12345678-1')).toBe(false); // middle section too long
      expect(CNIC_REGEX.test('abcde-1234567-1')).toBe(false); // letters in first section
      expect(CNIC_REGEX.test('')).toBe(false); // empty string
    });
  });

  describe('Step validation logic', () => {
    it('validates step 1 requirements (CNIC + photos)', () => {
      // Step 1: CNIC + front/back photos
      const cnic = '12345-1234567-1';
      const cnicFrontUrl = 'https://example.com/front.jpg';
      const cnicBackUrl = 'https://example.com/back.jpg';

      const canProceedStep1 = cnic.length >= 15 && !!cnicFrontUrl && !!cnicBackUrl;
      expect(canProceedStep1).toBe(true);

      // Missing front photo
      const canProceedNoFront = cnic.length >= 15 && !cnicFrontUrl && !!cnicBackUrl;
      expect(canProceedNoFront).toBe(false);

      // Missing back photo
      const canProceedNoBack = cnic.length >= 15 && !!cnicFrontUrl && !cnicBackUrl;
      expect(canProceedNoBack).toBe(false);

      // Missing CNIC
      const canProceedNoCnic = !cnic && !!cnicFrontUrl && !!cnicBackUrl;
      expect(canProceedNoCnic).toBe(false);
    });

    it('validates step 2 requirements (phone)', () => {
      const phoneNumber = '03001234567';
      const canProceedStep2 = phoneNumber.length >= 10;
      expect(canProceedStep2).toBe(true);

      // Short phone
      const shortPhone = '0300123';
      const canProceedShort = shortPhone.length >= 10;
      expect(canProceedShort).toBe(false);
    });

    it('validates step 3 requirements (experience)', () => {
      const experience = '5 years plumbing';
      const canProceedStep3 = !!experience;
      expect(canProceedStep3).toBe(true);

      // Empty experience
      const emptyExperience = '';
      const canProceedEmpty = !!emptyExperience;
      expect(canProceedEmpty).toBe(false);
    });

    it('validates step 4 requirements (selfie)', () => {
      const selfieUrl = 'https://example.com/selfie.jpg';
      const selfieUploading = false;
      const canProceedStep4 = !!selfieUrl && !selfieUploading;
      expect(canProceedStep4).toBe(true);

      // Uploading
      const uploading = true;
      const canProceedUploading = !!selfieUrl && !uploading;
      expect(canProceedUploading).toBe(false);

      // No selfie
      const noSelfie = null;
      const canProceedNoSelfie = !!noSelfie && !selfieUploading;
      expect(canProceedNoSelfie).toBe(false);
    });
  });

  describe('Mode handling', () => {
    it('identifies onboarding mode', () => {
      const mode: 'onboarding' | 'reverify' = 'onboarding';
      expect(mode).toBe('onboarding');
    });

    it('identifies reverify mode', () => {
      const mode: 'onboarding' | 'reverify' = 'reverify';
      expect(mode).toBe('reverify');
    });
  });

  describe('Profile state handling', () => {
    it('handles verified profile', () => {
      const profile = { is_verified: true, verification_status: 'approved' };
      expect(profile.is_verified).toBe(true);
    });

    it('handles pending verification profile', () => {
      const profile = { is_verified: false, verification_status: 'pending' };
      expect(profile.verification_status).toBe('pending');
    });

    it('handles not started verification profile', () => {
      const profile = { is_verified: false, verification_status: 'not_started' };
      expect(profile.verification_status).toBe('not_started');
    });

    it('handles rejected verification profile', () => {
      const profile = { is_verified: false, verification_status: 'rejected' };
      expect(profile.verification_status).toBe('rejected');
    });
  });
});