// Mock React Native modules
vi.mock('react-native', () => {
  const React = require('react');
  return {
    View: ({ children, ...props }: any) => React.createElement('View', props, children),
    Text: ({ children, ...props }: any) => React.createElement('Text', props, children),
    TextInput: ({ ...props }: any) => React.createElement('TextInput', props),
    TouchableOpacity: ({ children, onPress, ...props }: any) => React.createElement('TouchableOpacity', { ...props, onPress }, children),
    ScrollView: ({ children, ...props }: any) => React.createElement('ScrollView', props, children),
    Image: ({ ...props }: any) => React.createElement('Image', props),
    ActivityIndicator: ({ ...props }: any) => React.createElement('ActivityIndicator', props),
    Modal: ({ children, visible, ...props }: any) => visible ? React.createElement('Modal', props, children) : null,
    Alert: { alert: vi.fn() },
    Platform: { OS: 'ios', select: (obj: any) => obj.ios || obj.default },
    Dimensions: { get: () => ({ width: 375, height: 812 }) },
    StyleSheet: { create: (styles: any) => styles },
    PixelRatio: { get: () => 2 },
    NativeModules: { UIManager: { ViewPropTypes: {} } },
  };
});

vi.mock('react-native-reanimated', () => {
  const React = require('react');
  return {
    default: {
      View: ({ children, ...props }: any) => React.createElement('View', props, children),
      Text: ({ children, ...props }: any) => React.createElement('Text', props, children),
    },
    useSharedValue: vi.fn(() => ({ value: 0 })),
    useAnimatedStyle: vi.fn(() => ({})),
    withTiming: vi.fn((v) => v),
    withSpring: vi.fn((v) => v),
    interpolate: vi.fn(),
    Easing: { linear: 'linear' },
  };
});

vi.mock('react-native-gesture-handler', () => {
  const React = require('react');
  return {
    PanGestureHandler: ({ children, ...props }: any) => React.createElement('View', props, children),
    TapGestureHandler: ({ children, ...props }: any) => React.createElement('View', props, children),
    GestureDetector: ({ children, ...props }: any) => React.createElement('View', props, children),
  };
});

vi.mock('expo-web-browser', () => ({
  maybeCompleteAuthSession: vi.fn(),
  openAuthSessionAsync: vi.fn(),
  WebBrowser: {
    maybeCompleteAuthSession: vi.fn(),
    openAuthSessionAsync: vi.fn(),
  },
}));

vi.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    navigate: vi.fn(),
    goBack: vi.fn(),
    dispatch: vi.fn(),
  }),
  useRoute: () => ({ params: {} }),
  NavigationContainer: ({ children }: any) => children,
}));

vi.mock('@react-navigation/stack', () => ({
  createStackNavigator: () => ({
    Navigator: ({ children }: any) => children,
    Screen: ({ children }: any) => children,
  }),
}));

vi.mock('@react-navigation/bottom-tabs', () => ({
  createBottomTabNavigator: () => ({
    Navigator: ({ children }: any) => children,
    Screen: ({ children }: any) => children,
  }),
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
      signInWithPassword: vi.fn().mockResolvedValue({ data: { user: null, session: null }, error: null }),
      signUp: vi.fn().mockResolvedValue({ data: { user: null, session: null }, error: null }),
      signOut: vi.fn().mockResolvedValue({ error: null }),
      refreshSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
    },
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: null, error: null }),
      insert: vi.fn().mockReturnThis(),
      update: vi.fn().mockReturnThis(),
      delete: vi.fn().mockReturnThis(),
    })),
    rpc: vi.fn().mockResolvedValue({ data: null, error: null }),
  })),
}));

vi.mock('@/context', () => ({
  useAuth: () => ({
    user: null,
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
    updateProfile: vi.fn(),
    uploadAvatar: vi.fn(),
    uploadSelfie: vi.fn(),
    uploadCNIC: vi.fn(),
  }),
  useOAuth: () => ({
    signInWithGoogle: vi.fn(),
    signInWithFacebook: vi.fn(),
  }),
}));

vi.mock('@/hooks/useScreenTracking', () => ({
  useScreenTracking: vi.fn(),
}));

vi.mock('@/utils/errors', () => ({
  handleError: vi.fn(),
  AppError: class AppError extends Error {
    constructor(message: string, public code?: string, public statusCode?: number) {
      super(message);
      this.name = 'AppError';
    }
  },
}));

global.console = {
  ...console,
  warn: vi.fn(),
  error: vi.fn(),
  log: vi.fn(),
};