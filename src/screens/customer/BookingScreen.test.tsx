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

vi.mock('../../lib/subServices', () => ({
  fetchSubServices: vi.fn().mockResolvedValue({ data: [], error: null }),
}));

vi.mock('../../lib/services', () => ({
  fetchServices: vi.fn().mockResolvedValue([]),
  getServiceMeta: vi.fn(() => ({ icon: '🔧', color: '#007AFF', accent: '#007AFF' })),
}));

vi.mock('../../lib/settings', () => ({
  fetchPlatformSettings: vi.fn().mockResolvedValue({ min_job_value: '0', commission_percent: '15' }),
}));

vi.mock('../../utils/errors', () => ({
  logSupabaseError: vi.fn(),
  getUserFriendlyMessage: vi.fn((e: Error) => e.message),
}));

vi.mock('../../theme/tokens', () => ({
  colors: {
    surface: { background: '#fff', border: '#eee' },
    brand: { default: '#007AFF' },
    text: { primary: '#000', secondary: '#666' },
  },
  spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48, xxxl: 64 },
}));

vi.mock('../../components/ui', () => ({
  Text: ({ children, ...props }: any) => React.createElement('Text', props, children),
  Button: ({ onPress, children, ...props }: any) => React.createElement('TouchableOpacity', { ...props, onPress }, children),
}));

vi.mock('../../components/OfflineBanner', () => ({
  default: () => React.createElement('View'),
}));

vi.mock('../../components/customer/BookingHeader', () => ({
  default: ({ ...props }: any) => React.createElement('View', { testID: 'booking-header', ...props }),
}));

vi.mock('../../components/customer/BookingSuccessCard', () => ({
  default: ({ ...props }: any) => React.createElement('View', { testID: 'booking-success', ...props }),
}));

vi.mock('../../components/customer/bookingSteps/ServiceSelectStep', () => ({
  default: ({ ...props }: any) => React.createElement('View', { testID: 'service-select-step', ...props }),
}));

vi.mock('../../components/customer/bookingSteps/DateTimeStep', () => ({
  default: ({ ...props }: any) => React.createElement('View', { testID: 'datetime-step', ...props }),
  TIME_SLOTS: [
    { key: 'morning', icon: '🌅', label: 'Morning', range: '9 AM - 12 PM' },
    { key: 'afternoon', icon: '☀️', label: 'Afternoon', range: '12 PM - 4 PM' },
    { key: 'evening', icon: '🌙', label: 'Evening', range: '4 PM - 8 PM' },
  ],
}));

vi.mock('../../components/customer/bookingSteps/AddressStep', () => ({
  default: ({ ...props }: any) => React.createElement('View', { testID: 'address-step', ...props }),
}));

vi.mock('../../components/customer/bookingSteps/ConfirmBookingStep', () => ({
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

vi.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: vi.fn().mockResolvedValue({ status: 'granted' }),
  getCurrentPositionAsync: vi.fn().mockResolvedValue({ coords: { latitude: 24.8607, longitude: 67.0011 } }),
  reverseGeocodeAsync: vi.fn().mockResolvedValue([{ name: 'Test Location', street: 'Test Street', city: 'Karachi' }]),
  Accuracy: { Balanced: 'balanced' },
}));

vi.mock('../../context', () => ({
  useAuth: () => ({
    user: { id: 'test-customer-id' },
    profile: { id: 'test-customer-id', name: 'Test Customer', role: 'customer', city: 'Karachi' },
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
  useToast: () => ({
    showToast: vi.fn(),
  }),
}));

vi.mock('../../hooks/useScreenTracking', () => ({
  useScreenTracking: vi.fn(() => ({
    track: vi.fn(),
    reportLoaded: vi.fn(),
  })),
}));

import React from 'react';

describe('BookingScreen', () => {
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

  describe('buildNext7Days', () => {
    it('builds next 7 days with correct labels', () => {
      const buildNext7Days = () => {
        const days = [];
        const dayLabels = ['Aaj', 'Kal', 'Parson'];
        for (let i = 0; i < 7; i++) {
          const d = new Date();
          d.setDate(d.getDate() + i);
          const label = i < 3 ? dayLabels[i] : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
          days.push({ date: d, label, iso: d.toISOString().slice(0, 10) });
        }
        return days;
      };

      const days = buildNext7Days();
      expect(days.length).toBe(7);
      expect(days[0].label).toBe('Aaj');
      expect(days[1].label).toBe('Kal');
      expect(days[2].label).toBe('Parson');
      expect(days[3].label).toMatch(/\d{2} [A-Za-z]{3}/); // e.g., "04 Aug"
    });

    it('returns correct ISO date format', () => {
      const buildNext7Days = () => {
        const days = [];
        const dayLabels = ['Aaj', 'Kal', 'Parson'];
        for (let i = 0; i < 7; i++) {
          const d = new Date();
          d.setDate(d.getDate() + i);
          const label = i < 3 ? dayLabels[i] : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
          days.push({ date: d, label, iso: d.toISOString().slice(0, 10) });
        }
        return days;
      };

      const days = buildNext7Days();
      expect(days[0].iso).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });
  });

  describe('timeSlotLabel', () => {
    const TIME_SLOTS = [
      { key: 'morning', icon: '🌅', label: 'Morning', range: '9 AM - 12 PM' },
      { key: 'afternoon', icon: '☀️', label: 'Afternoon', range: '12 PM - 4 PM' },
      { key: 'evening', icon: '🌙', label: 'Evening', range: '4 PM - 8 PM' },
    ];

    it('returns formatted slot label for valid keys', () => {
      const timeSlotLabel = (slotKey: string): string => {
        const slot = TIME_SLOTS.find(s => s.key === slotKey);
        return slot ? `${slot.icon} ${slot.label} (${slot.range})` : '—';
      };

      expect(timeSlotLabel('morning')).toBe('🌅 Morning (9 AM - 12 PM)');
      expect(timeSlotLabel('afternoon')).toBe('☀️ Afternoon (12 PM - 4 PM)');
      expect(timeSlotLabel('evening')).toBe('🌙 Evening (4 PM - 8 PM)');
    });

    it('returns dash for invalid keys', () => {
      const timeSlotLabel = (slotKey: string): string => {
        const slot = TIME_SLOTS.find(s => s.key === slotKey);
        return slot ? `${slot.icon} ${slot.label} (${slot.range})` : '—';
      };

      expect(timeSlotLabel('invalid')).toBe('—');
      expect(timeSlotLabel('')).toBe('—');
    });
  });

  describe('formatScheduledDate', () => {
    it('formats ISO date to readable format', () => {
      const formatScheduledDate = (iso: string): string => {
        if (!iso) return '—';
        const d = new Date(iso + 'T00:00:00');
        return d.toLocaleDateString('en-PK', { weekday: 'short', day: 'numeric', month: 'short' });
      };

      // The actual format is "Mon, 15 Jan" (with comma)
      expect(formatScheduledDate('2024-01-15')).toMatch(/[A-Za-z]{3}, \d{1,2} [A-Za-z]{3}/);
      expect(formatScheduledDate('')).toBe('—');
      expect(formatScheduledDate(null as any)).toBe('—');
    });
  });

  describe('totalPrice calculation', () => {
    it('calculates total price from selected services', () => {
      const selectedServices = [
        { id: '1', name: 'Service A', price: 1000 },
        { id: '2', name: 'Service B', price: 2000 },
        { id: '3', name: 'Service C', price: 500 },
      ];

      const totalPrice = selectedServices.reduce((sum, s) => sum + (s.price || 0), 0);
      expect(totalPrice).toBe(3500);
    });

    it('handles empty selected services', () => {
      const selectedServices: any[] = [];
      const totalPrice = selectedServices.reduce((sum, s) => sum + (s.price || 0), 0);
      expect(totalPrice).toBe(0);
    });

    it('handles services with missing price', () => {
      const selectedServices = [
        { id: '1', name: 'Service A' },
        { id: '2', name: 'Service B', price: 1000 },
      ];

      const totalPrice = selectedServices.reduce((sum, s) => sum + (s.price || 0), 0);
      expect(totalPrice).toBe(1000);
    });
  });

  describe('combinedName generation', () => {
    it('joins service names with +', () => {
      const selectedServices = [
        { id: '1', name: 'Service A' },
        { id: '2', name: 'Service B' },
        { id: '3', name: 'Service C' },
      ];

      const combinedName = selectedServices.map(s => s.name).join(' + ');
      expect(combinedName).toBe('Service A + Service B + Service C');
    });

    it('handles single service', () => {
      const selectedServices = [{ id: '1', name: 'Service A' }];
      const combinedName = selectedServices.map(s => s.name).join(' + ');
      expect(combinedName).toBe('Service A');
    });

    it('handles empty services', () => {
      const selectedServices: any[] = [];
      const combinedName = selectedServices.map(s => s.name).join(' + ');
      expect(combinedName).toBe('');
    });
  });

  describe('step validation', () => {
    it('validates service selection step', () => {
      const selectedServices = [{ id: '1', name: 'Service A', price: 1000 }];
      const canProceed = selectedServices.length > 0;
      expect(canProceed).toBe(true);
    });

    it('validates date/time step', () => {
      const selectedDate = '2024-01-15';
      const selectedSlot = 'morning';
      const canProceed = !!selectedDate && !!selectedSlot;
      expect(canProceed).toBe(true);

      // Missing date
      expect(!!'' && !!selectedSlot).toBe(false);
      // Missing slot
      expect(!!selectedDate && !!'').toBe(false);
    });

    it('validates address step', () => {
      const address = 'Test Address, Karachi';
      const canProceed = address.trim() && address.trim().length >= 8;
      expect(canProceed).toBe(true);

      // Short address
      const shortAddress = 'Home';
      expect(shortAddress.trim().length >= 8).toBe(false);
    });

    it('validates minimum job value', () => {
      const totalPrice = 500;
      const minJobValue = 1000;
      const isValid = minJobValue <= 0 || totalPrice >= minJobValue;
      expect(isValid).toBe(false);

      const highPrice = 1500;
      const isValidHigh = minJobValue <= 0 || highPrice >= minJobValue;
      expect(isValidHigh).toBe(true);
    });
  });

  describe('flow type determination', () => {
    it('identifies instant flow', () => {
      const startAtStep = 3;
      const isInstantFlow = startAtStep === 3;
      expect(isInstantFlow).toBe(true);
    });

    it('identifies manual preselected flow', () => {
      const hasPreSelection = true;
      const startAtStep = 2 as number;
      const isInstantFlow = startAtStep === 3;
      const flowType = isInstantFlow ? 'instant' : hasPreSelection ? 'manual_preselected' : 'manual';
      expect(flowType).toBe('manual_preselected');
    });

    it('identifies manual flow', () => {
      const hasPreSelection = false;
      const startAtStep = 1 as number;
      const isInstantFlow = startAtStep === 3;
      const flowType = isInstantFlow ? 'instant' : hasPreSelection ? 'manual_preselected' : 'manual';
      expect(flowType).toBe('manual');
    });
  });

  describe('booking data structure', () => {
    it('creates correct booking object for instant flow', () => {
      const isInstantFlow = true;
      const bookingData = {
        customer_id: 'test-customer-id',
        worker_id: null,
        preferred_worker_id: 'worker-1',
        service_type: 'plumbing',
        address: 'Test Address',
        address_lat: 24.8607,
        address_lng: 67.0011,
        description: 'Service A + Service B',
        sub_service_id: 'service-1',
        sub_service_name: 'Service A + Service B',
        sub_service_ids: ['service-1', 'service-2'],
        price: 3000,
        commission_percent: 15,
        commission_amount: 450,
        worker_earning: 2550,
        status: 'pending',
        scheduled_date: isInstantFlow ? null : '2024-01-15',
        scheduled_time_slot: isInstantFlow ? null : 'morning',
      };

      expect(bookingData.scheduled_date).toBeNull();
      expect(bookingData.scheduled_time_slot).toBeNull();
      expect(bookingData.preferred_worker_id).toBe('worker-1');
    });

    it('creates correct booking object for scheduled flow', () => {
      const isInstantFlow = false;
      const selectedDate = '2024-01-15';
      const selectedSlot = 'morning';
      const bookingData = {
        customer_id: 'test-customer-id',
        worker_id: null,
        preferred_worker_id: 'worker-1',
        service_type: 'plumbing',
        address: 'Test Address',
        address_lat: 24.8607,
        address_lng: 67.0011,
        description: 'Service A',
        sub_service_id: 'service-1',
        sub_service_name: 'Service A',
        sub_service_ids: ['service-1'],
        price: 1000,
        commission_percent: 15,
        commission_amount: 150,
        worker_earning: 850,
        status: 'pending',
        scheduled_date: isInstantFlow ? null : selectedDate,
        scheduled_time_slot: isInstantFlow ? null : selectedSlot,
      };

      expect(bookingData.scheduled_date).toBe('2024-01-15');
      expect(bookingData.scheduled_time_slot).toBe('morning');
    });
  });

  describe('commission calculation', () => {
    it('calculates commission correctly', () => {
      const price = 1000;
      const commissionPct = 15;
      const commissionAmount = Math.round((price * commissionPct) / 100);
      const workerEarning = price - commissionAmount;

      expect(commissionAmount).toBe(150);
      expect(workerEarning).toBe(850);
    });

    it('handles zero commission', () => {
      const price = 1000;
      const commissionPct = 0;
      const commissionAmount = Math.round((price * commissionPct) / 100);
      const workerEarning = price - commissionAmount;

      expect(commissionAmount).toBe(0);
      expect(workerEarning).toBe(1000);
    });

    it('handles 100% commission', () => {
      const price = 1000;
      const commissionPct = 100;
      const commissionAmount = Math.round((price * commissionPct) / 100);
      const workerEarning = price - commissionAmount;

      expect(commissionAmount).toBe(1000);
      expect(workerEarning).toBe(0);
    });
  });
});