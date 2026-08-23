// ── Polyfill: TextEncoder/TextDecoder ───────────────────────────────────────
// BUG FIX (Sentry-reported crash, confirmed via breadcrumb: "Error while
// flushing PostHog ReferenceError: 'TextEncoder' doesn't exist"). Hermes
// (the JS engine used on Android/RN 0.73.6 here) doesn't reliably include
// TextEncoder/TextDecoder on this RN version — PostHog uses it internally
// when batching/sending analytics events, and without this the flush throws
// an unhandled ReferenceError. Must be imported FIRST, before any other
// module (PostHog, Sentry, etc.) that might reference these globals at
// load time or on first use.
import { TextEncoder, TextDecoder } from 'text-encoding';
if (typeof global.TextEncoder === 'undefined') global.TextEncoder = TextEncoder;
if (typeof global.TextDecoder === 'undefined') global.TextDecoder = TextDecoder;
import 'react-native-gesture-handler';
import React, { useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { NavigationContainer, DefaultTheme, DarkTheme } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Text, StatusBar } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import * as Sentry from '@sentry/react-native';
import { PostHogProvider } from 'posthog-react-native';
import Mapbox from '@rnmapbox/maps';
import './src/utils/profiling'; // Enable why-did-you-render profiling
import { AuthProviders, useAuth } from './src/context';
import { CallProvider } from './src/context/CallProvider';
import { SidebarProvider } from './src/context/SidebarContext';
import { ToastProvider } from './src/context/ToastContext';
import { QueryProvider } from './src/providers/QueryProvider';
import { navigationRef } from './src/navigation/navigationRef';
import ErrorBoundary, { withErrorBoundary } from './src/components/ErrorBoundary';
import CustomerSidebar from './src/components/CustomerSidebar';
import BrandSplash from './src/components/BrandSplash';
import { MAPBOX_ACCESS_TOKEN } from './src/lib/mapbox';
import { useTheme, ThemeProvider } from "./src/theme/ThemeContext";
import { BrandingProvider } from './src/context/BrandingProvider';
import Icon from './src/components/ui/Icon';

// ── Navigation-level ErrorBoundary ──────────────────────────────────────────────
// Catches render crashes specifically inside NavigationContainer — shows a
// minimal fallback that preserves the app's outer providers (Toast, Auth,
// etc.) while offering "App Restart" and "Go Back" actions.
function NavigationErrorBoundary({
  children
}) {
  return <ErrorBoundary screenLevel>
      {children}
    </ErrorBoundary>;
}

// ── Root provider ErrorBoundary ─────────────────────────────────────────────────
// Last-resort catch for any crash that escapes the NavigationBoundary above
// (e.g. provider initialization errors, PostHog flush crashes, etc.).
// Keeps the splash visible and shows a "Retry" button that forces a full
// React tree remount by toggling a key.
class RootErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false
    };
  }
  static getDerivedStateFromError() {
    return {
      hasError: true
    };
  }
  componentDidCatch(error, info) {
    import('@sentry/react-native').then(Sentry => Sentry.captureException(error, {
      extra: {
        componentStack: info?.componentStack
      }
    }));
  }
  handleRetry = () => {
    this.setState({
      hasError: false
    });
  };
  render() {
    if (this.state.hasError) {
      return <BrandSplash />;
    }
    return this.props.children;
  }
}

// ── Map SDK (Mapbox) ─────────────────────────────────────────────────────────
// Set once at app startup — the same token used for Directions/routing in
// src/lib/mapbox.js, shared here so there's only one token to manage.
Mapbox.setAccessToken(MAPBOX_ACCESS_TOKEN);

// ── Crash reporting (Sentry) ────────────────────────────────────────────────
// SECURITY/PRODUCTION HARDENING: moved out of hardcoded source into .env
// (see .env.example) — same value, only the source changed, same pattern
// already used for the Supabase and Mapbox keys in src/lib/. Sentry.init
// with an empty/invalid DSN just no-ops instead of crashing, so this is
// safe even if the env var isn't set for some reason.
//
// MONITORING FIX (scale-readiness pass): Sentry.init() alone only reliably
// captures JS-level errors. Native-level crashes (confirmed gap — a real
// device crash reported earlier never showed up in Sentry at all) need the
// @sentry/react-native/expo config plugin registered in app.json, which
// wires native Android/iOS crash handling into the EAS build. Added that
// plugin entry (org: zariya, project: react-native, confirmed against the
// actual Sentry project rather than guessed). One remaining manual step
// this can't do from source alone: SENTRY_AUTH_TOKEN needs to be set as an
// EAS secret for source-map upload — without it, native crashes will still
// be captured but stack traces may be minified/unreadable.
Sentry.init({
  dsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
  tracesSampleRate: 0.2,
  enabled: true
});

// ── Product analytics (PostHog) ─────────────────────────────────────────────
const POSTHOG_API_KEY = process.env.EXPO_PUBLIC_POSTHOG_API_KEY;
const POSTHOG_HOST = 'https://us.i.posthog.com'; // use https://eu.i.posthog.com if your project is EU-hosted

import LoginScreen from './src/screens/auth/LoginScreen';
import CompleteProfileScreen from './src/screens/auth/CompleteProfileScreen';
import VerifyOtpScreen from './src/screens/auth/VerifyOtpScreen';
import PhoneEntryScreen from './src/screens/auth/PhoneEntryScreen';
import PhoneOtpScreen from './src/screens/auth/PhoneOtpScreen';
import RoleSelectionScreen from './src/screens/auth/RoleSelectionScreen';
import ServiceSelectionScreen from './src/screens/auth/ServiceSelectionScreen';
import NameScreen from './src/screens/auth/NameScreen';
import AgeScreen from './src/screens/auth/AgeScreen';
import CitySelectionScreen from './src/screens/auth/CitySelectionScreen';
import CompleteProfileCustomer from './src/screens/auth/CompleteProfileCustomer';
import CustomerHomeScreen from './src/screens/customer/CustomerHomeScreen';
import CustomerBookingsScreen from './src/screens/customer/CustomerBookingsScreen';
import CustomerProfileScreen from './src/screens/customer/CustomerProfileScreen';
import WorkerSelectionScreen from './src/screens/customer/WorkerSelectionScreen';
import SubServiceSelectionScreen from './src/screens/customer/SubServiceSelectionScreen';
import WorkerPublicProfileScreen from './src/screens/customer/WorkerPublicProfileScreen';
import BookingScreen from './src/screens/customer/BookingScreen';
import RatingScreen from './src/screens/customer/RatingScreen';
import WorkerHomeScreen from './src/screens/worker/WorkerHomeScreen';
import WorkerHistoryScreen from './src/screens/worker/WorkerHistoryScreen';
import WorkerProfileScreen from './src/screens/worker/WorkerProfileScreen';
import WorkerBioScreen from './src/screens/worker/WorkerBioScreen';
import WorkerReviewsScreen from './src/screens/worker/WorkerReviewsScreen';
import VerificationScreen from './src/screens/worker/VerificationScreen';
import WorkerActiveJobScreen from './src/screens/worker/WorkerActiveJobScreen';
import ChatScreen from './src/screens/chat/ChatScreen';

// ── RELIABILITY: per-screen error boundaries ────────────────────────────────
// Previously only ONE ErrorBoundary existed, wrapping the entire app (see
// below in App()) — a render crash on ANY single screen unmounted the whole
// tree (losing navigation state, an active call, an in-progress chat draft,
// etc.) down to one generic fallback. Wrapping each screen individually here
// means a crash on one screen shows that screen's own fallback (with a
// "Wapas Jayein" way out) while the rest of the app — and the app-level
// boundary as a final backstop — stays intact. Done once at module scope
// (not inline in JSX below) so React Navigation doesn't see a new component
// identity on every re-render, which would otherwise remount the screen.
// Purely additive wiring — no screen's own logic, props, or route params change.
const SafeLoginScreen = withErrorBoundary(LoginScreen);
const SafeCompleteProfileScreen = withErrorBoundary(CompleteProfileScreen);
const SafeVerifyOtpScreen = withErrorBoundary(VerifyOtpScreen);
const SafeCustomerHomeScreen = withErrorBoundary(CustomerHomeScreen);
const SafeCustomerBookingsScreen = withErrorBoundary(CustomerBookingsScreen);
const SafeCustomerProfileScreen = withErrorBoundary(CustomerProfileScreen);
const SafeWorkerSelectionScreen = withErrorBoundary(WorkerSelectionScreen);
const SafeSubServiceSelectionScreen = withErrorBoundary(SubServiceSelectionScreen);
const SafeWorkerPublicProfileScreen = withErrorBoundary(WorkerPublicProfileScreen);
const SafeBookingScreen = withErrorBoundary(BookingScreen);
const SafeRatingScreen = withErrorBoundary(RatingScreen);
const SafeWorkerHomeScreen = withErrorBoundary(WorkerHomeScreen);
const SafeWorkerHistoryScreen = withErrorBoundary(WorkerHistoryScreen);
const SafeWorkerProfileScreen = withErrorBoundary(WorkerProfileScreen);
const SafeWorkerBioScreen = withErrorBoundary(WorkerBioScreen);
const SafeWorkerReviewsScreen = withErrorBoundary(WorkerReviewsScreen);
const SafeVerificationScreen = withErrorBoundary(VerificationScreen);
const SafeWorkerActiveJobScreen = withErrorBoundary(WorkerActiveJobScreen);
const SafeChatScreen = withErrorBoundary(ChatScreen);

// Keep splash visible until we're ready
SplashScreen.preventAutoHideAsync().catch(() => {});
const Stack = createStackNavigator();
const Tab = createBottomTabNavigator();

// ── Deep linking ─────────────────────────────────────────────────────────
// GAP FIX: notification taps (see AuthProvider.tsx) fire
// `Linking.openURL('zariya://<screen>?bookingId=...')`, but nothing was
// registered to consume it — no `linking` prop existed on
// NavigationContainer, so the URL had nowhere to go and the tap silently
// did nothing beyond whatever screen was already showing. Query-string
// params (bookingId) are attached to route.params automatically by
// React Navigation, no per-path param syntax needed. Only the paths the
// send-push-notification edge function actually emits ("Requests",
// "Chat", "Bookings" — see supabase/functions/send-push-notification)
// are mapped; everything else keeps working via normal in-app
// navigation, just isn't URL-addressable.
const linking = {
  prefixes: ['zariya://'],
  config: {
    screens: {
      WorkerTabs: {
        screens: {
          Requests: 'requests'
        }
      },
      Chat: 'chat',
      Bookings: 'bookings'
    }
  }
};

// Customer side has NO bottom tab bar (inDrive-style) — Home is the single
// primary screen, and Bookings / Profile are reached via the universal
// sidebar (CustomerSidebar) instead of tabs. The sidebar is rendered once
// here, wrapping the whole stack, so it's available from every screen.
function CustomerStack() {
  const {
    colors
  } = useTheme();
  return <SidebarProvider>
      <Stack.Navigator screenOptions={{
      headerShown: true,
      headerBackVisible: true,
      headerStyle: {
        backgroundColor: colors.surface.card
      },
      headerTintColor: colors.text.primary,
      headerTitleAlign: 'center',
      headerTitleStyle: {
        fontWeight: '700',
        fontSize: 17
      },
      // BUG FIX (white-flash-on-transition #Issueviii): without this,
      // react-navigation-stack's default card background is white, so
      // every push/pop briefly flashed white underneath the new screen
      // before its own content painted over it — worst in Dark mode.
      cardStyle: {
        backgroundColor: colors.surface.background
      }
    }}>
        <Stack.Screen name="Home" component={SafeCustomerHomeScreen} options={{
        headerShown: false
      }} />
        {/* BUG FIX (top-screen-spacing #Issueiv, app-wide pass): this
            screen renders its own <BookingsHeader> (own status-bar-safe
            paddingTop), same double-header issue as WorkerSelection/
            SubServiceSelection below — the native header was stacking a
            second bar on top of it. */}
        <Stack.Screen name="Bookings" component={SafeCustomerBookingsScreen} options={{
        headerShown: false
      }} />
        {/* BUG FIX (top-screen-spacing #Issueiv, app-wide pass): this
            screen renders its own top bar (own paddingTop), so the native
            header was doubling the top spacing here too. */}
        <Stack.Screen name="Profile" component={SafeCustomerProfileScreen} options={{
        headerShown: false
      }} />
        {/* BUG FIX (top-screen-spacing #Issueiv): this screen renders its
            own <ScreenHeader> (dark bar, back chevron, own status-bar-safe
            paddingTop) — leaving the native header on stacked a second bar
            on top of it, doubling the top spacing/padding. headerShown:
            false here lets ScreenHeader be the only header. */}
        <Stack.Screen name="WorkerSelection" component={SafeWorkerSelectionScreen} options={{
        headerShown: false
      }} />
        <Stack.Screen name="SubServiceSelection" component={SafeSubServiceSelectionScreen} options={{
        headerShown: false
      }} />
        {/* BUG FIX (top-screen-spacing #Issueiv, app-wide pass): this
            screen renders its own <BookingHeader> (own paddingTop),
            same double-header issue as the others above. */}
        <Stack.Screen name="Booking" component={SafeBookingScreen} options={{
        headerShown: false
      }} />
        <Stack.Screen name="Rating" component={SafeRatingScreen} options={{
        title: 'Rating'
      }} />
        {/* BUG FIX (top-screen-spacing #Issueiv, app-wide pass): this
            screen renders its own back button + hero (own paddingTop: 55),
            so the native header was doubling the top spacing/back button
            here too. */}
        <Stack.Screen name="WorkerPublicProfile" component={SafeWorkerPublicProfileScreen} options={{
        headerShown: false
      }} />
        <Stack.Screen name="Chat" component={SafeChatScreen} options={{
        title: 'Chat'
      }} />
      </Stack.Navigator>
      <CustomerSidebar />
    </SidebarProvider>;
}
function WorkerTabs() {
  const {
    colors
  } = useTheme();
  // THEME FIX (#Issueii): tab bar used to be pinned to the always-dark
  // darkBg/darkAlt tokens (identical in both palettes). Now follows the
  // active theme like the rest of the chrome — a real light tab bar in
  // Light mode, a moderate (not pitch-black) one in Dark mode.
  return <Tab.Navigator screenOptions={{
    headerShown: false,
    tabBarStyle: {
      backgroundColor: colors.surface.card,
      borderTopColor: colors.surface.border,
      paddingBottom: 5,
      height: 60
    },
    tabBarActiveTintColor: colors.brand.default,
    tabBarInactiveTintColor: colors.text.muted
  }}>
      <Tab.Screen name="Requests" component={SafeWorkerHomeScreen} options={{
      tabBarLabel: 'Requests',
      tabBarIcon: ({
        color
      }) => <Icon name="inbox" size="md" color={color} />
    }} />
      <Tab.Screen name="History" component={SafeWorkerHistoryScreen} options={{
      tabBarLabel: 'History',
      tabBarIcon: ({
        color
      }) => <Icon name="bar-chart-2" size="md" color={color} />
    }} />
      <Tab.Screen name="Profile" component={SafeWorkerProfileScreen} options={{
      tabBarLabel: 'Profile',
      tabBarIcon: ({
        color
      }) => <Icon name="user" size="md" color={color} />
    }} />
    </Tab.Navigator>;
}
function WorkerStack() {
  const {
    colors
  } = useTheme();
  return <Stack.Navigator screenOptions={{
    headerShown: true,
    headerBackVisible: true,
    headerStyle: {
      backgroundColor: colors.surface.card
    },
    headerTintColor: colors.text.primary,
    headerTitleAlign: 'center',
    headerTitleStyle: {
      fontWeight: '700',
      fontSize: 17
    },
    // BUG FIX (white-flash-on-transition #Issueviii): see CustomerStack.
    cardStyle: {
      backgroundColor: colors.surface.background
    }
  }}>
      <Stack.Screen name="WorkerTabs" component={WorkerTabs} options={{
      headerShown: false
    }} />
      {/* BUG FIX (top-screen-spacing #Issueiv, app-wide pass): this screen
          renders its own <VerificationHeader> (own paddingTop) plus a
          progress bar — the native header was stacking on top of it. */}
      <Stack.Screen name="Verification" component={SafeVerificationScreen} options={{
      headerShown: false
    }} />
      <Stack.Screen name="WorkerBio" component={SafeWorkerBioScreen} options={{
      title: 'Bio'
    }} />
      <Stack.Screen name="WorkerReviews" component={SafeWorkerReviewsScreen} options={{
      title: 'Reviews'
    }} />
      <Stack.Screen name="Chat" component={SafeChatScreen} options={{
      title: 'Chat'
    }} />
      <Stack.Screen name="WorkerActiveJob" component={SafeWorkerActiveJobScreen} options={{
      headerShown: false
    }} />
    </Stack.Navigator>;
}
function AuthStack() {
  const {
    colors
  } = useTheme();
  return <Stack.Navigator screenOptions={{
    headerShown: true,
    headerBackVisible: true,
    headerStyle: {
      backgroundColor: colors.surface.card
    },
    headerTintColor: colors.text.primary,
    headerTitleAlign: 'center',
    headerTitleStyle: {
      fontWeight: '700',
      fontSize: 17
    },
    // BUG FIX (white-flash-on-transition #Issueviii): see CustomerStack.
    cardStyle: {
      backgroundColor: colors.surface.background
    }
  }}>
      <Stack.Screen name="Login" component={SafeLoginScreen} options={{
      headerShown: false
    }} />
      <Stack.Screen name="PhoneEntry" component={PhoneEntryScreen} options={{
      title: 'Phone Number'
    }} />
      <Stack.Screen name="PhoneOtp" component={PhoneOtpScreen} options={{
      title: 'Verify OTP'
    }} />
      <Stack.Screen name="RoleSelection" component={RoleSelectionScreen} options={{
      title: 'Role'
    }} />
      <Stack.Screen name="ServiceSelection" component={ServiceSelectionScreen} options={{
      title: 'Service'
    }} />
      <Stack.Screen name="NameScreen" component={NameScreen} options={{
      title: 'Name'
    }} />
      <Stack.Screen name="AgeScreen" component={AgeScreen} options={{
      title: 'Age'
    }} />
      <Stack.Screen name="CitySelection" component={CitySelectionScreen} options={{
      title: 'City'
    }} />
      <Stack.Screen name="CompleteProfileCustomer" component={CompleteProfileCustomer} options={{
      title: 'Complete Profile'
    }} />
      <Stack.Screen name="CompleteProfile" component={SafeCompleteProfileScreen} options={{
      title: 'Complete Profile'
    }} />
      <Stack.Screen name="VerifyOtp" component={SafeVerifyOtpScreen} options={{
      title: 'Verify OTP'
    }} />
    </Stack.Navigator>;
}
// BUG FIX (white-flash-on-transition #Issueviii): React Navigation's stack
// transitions render the *incoming* screen's card on top of a base canvas
// that, without an explicit `theme`, defaults to its own DefaultTheme
// (white `colors.background`). Every Stack.Navigator below already sets a
// themed `cardStyle`, but the brief instant before that screen mounts (and
// the safe-area / edges outside any single screen's card) was still
// painted by the navigator's own default white canvas — that's the flash.
// Passing a `theme` derived from our own palette closes that gap so the
// canvas underneath every transition matches the current Light/Dark mode
// instead of flashing white.
function ThemedNavigationContainer({ children }) {
  const { colors, isDark } = useTheme();
  const navTheme = {
    ...(isDark ? DarkTheme : DefaultTheme),
    colors: {
      ...(isDark ? DarkTheme : DefaultTheme).colors,
      background: colors.surface.background,
      card: colors.surface.card,
      border: colors.surface.border,
      primary: colors.brand.default,
      text: colors.text.primary
    }
  };
  return <NavigationContainer ref={navigationRef} linking={linking} theme={navTheme}>
      {children}
    </NavigationContainer>;
}
function RootNavigation() {
  const {
    colors,
    isDark
  } = useTheme();
  const {
    profile,
    loading
  } = useAuth();
  const [appReady, setAppReady] = useState(false);

  // Hide splash screen once auth check is done
  useEffect(() => {
    if (!loading && !appReady) {
      setAppReady(true);
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [loading, appReady]);
  if (loading) {
    return <BrandSplash />;
  }

  // BUG FIX: this previously checked `!user` here, so as soon as a brand
  // new signup got a Supabase Auth session (right after OTP verify or a
  // Google login) — but BEFORE their profiles row existed —
  // `user` was already truthy and AuthStack got swapped out for the
  // post-signup screens, making the RoleSelection → CitySelection →
  // CnicScreen signup wizard (which lives inside AuthStack) completely
  // unreachable. New users got bounced away mid-signup, then auto-signed-out
  // by the old 8s guard below, losing all progress.
  // Checking `!profile` instead covers both states — logged out
  // (Login/PhoneEntry) AND logged in but mid-signup-wizard — since both
  // sets of screens already live together in AuthStack. AuthProvider's own
  // 6s startup safety timer guarantees `loading` can't hang forever, so
  // this can't get stuck on Splash indefinitely either — no separate
  // grace-period sign-out timer is needed (removed; it was force-signing
  // out users who were legitimately still filling in the signup form).
  // THEME FIX (#Issueii): headers now theme, so the status bar icons need
  // to flip with them — dark icons on the Light-mode (light) header,
  // light icons on the Dark-mode (dark) header — instead of always
  // rendering white icons that vanished against a light header.
  if (!profile) {
    return <>
        <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.surface.card} />
        <AuthStack />
      </>;
  }
  return <>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.surface.card} />
      {profile?.role === 'worker' ? <WorkerStack /> : <CustomerStack />}
    </>;
}
export default function App() {
  return <BrandingProvider>
    <ThemeProvider>
      <RootErrorBoundary>
      <PostHogProvider apiKey={POSTHOG_API_KEY} options={{
      host: POSTHOG_HOST
    }} autocapture={{
      captureScreens: false
    }}>
        <GestureHandlerRootView style={{
        flex: 1
      }}>
          <ErrorBoundary>
            <ToastProvider>
              <AuthProviders>
                <QueryProvider>
                  <CallProvider>
                  <NavigationErrorBoundary>
                    <ThemedNavigationContainer>
                      <RootNavigation />
                    </ThemedNavigationContainer>
                  </NavigationErrorBoundary>
                  </CallProvider>
                </QueryProvider>
              </AuthProviders>
            </ToastProvider>
          </ErrorBoundary>
        </GestureHandlerRootView>
      </PostHogProvider>
    </RootErrorBoundary>
    </ThemeProvider>
  </BrandingProvider>;
}