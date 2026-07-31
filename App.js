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
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Text, StatusBar } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SplashScreen from 'expo-splash-screen';
import * as Sentry from '@sentry/react-native';
import { PostHogProvider } from 'posthog-react-native';
import Mapbox from '@rnmapbox/maps';
import './src/utils/profiling'; // Enable why-did-you-render profiling
import { AuthProviders } from './src/context';
import { CallProvider } from './src/context/CallProvider';
import { SidebarProvider } from './src/context/SidebarContext';
import { ToastProvider } from './src/context/ToastContext';
import { QueryProvider } from './src/providers/QueryProvider';
import { navigationRef } from './src/navigation/navigationRef';
import ErrorBoundary, { withErrorBoundary } from './src/components/ErrorBoundary';
import CustomerSidebar from './src/components/CustomerSidebar';
import BrandSplash from './src/components/BrandSplash';
import { MAPBOX_ACCESS_TOKEN } from './src/lib/mapbox';
import { colors } from './src/theme/tokens';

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
  enabled: true,
});

// ── Product analytics (PostHog) ─────────────────────────────────────────────
const POSTHOG_API_KEY = process.env.EXPO_PUBLIC_POSTHOG_API_KEY;
const POSTHOG_HOST = 'https://us.i.posthog.com'; // use https://eu.i.posthog.com if your project is EU-hosted

import LoginScreen from './src/screens/auth/LoginScreen';
import OnboardingScreen from './src/screens/auth/OnboardingScreen';
import CompleteProfileScreen from './src/screens/auth/CompleteProfileScreen';
import VerifyOtpScreen from './src/screens/auth/VerifyOtpScreen';
import PhoneEntryScreen from './src/screens/auth/PhoneEntryScreen';
import PhoneOtpScreen from './src/screens/auth/PhoneOtpScreen';
import RoleSelectionScreen from './src/screens/auth/RoleSelectionScreen';
import ServiceSelectionScreen from './src/screens/auth/ServiceSelectionScreen';
import NameScreen from './src/screens/auth/NameScreen';
import AgeScreen from './src/screens/auth/AgeScreen';
import CitySelectionScreen from './src/screens/auth/CitySelectionScreen';
import CnicScreen from './src/screens/auth/CnicScreen';
import CompleteProfileCustomer from './src/screens/auth/CompleteProfileCustomer';
import CustomerHomeScreen from './src/screens/customer/CustomerHomeScreen';
import CustomerBookingsScreen from './src/screens/customer/CustomerBookingsScreen';
import CustomerProfileScreen from './src/screens/customer/CustomerProfileScreen';
import WorkerSelectionScreen from './src/screens/customer/WorkerSelectionScreen';
import WorkerPublicProfileScreen from './src/screens/customer/WorkerPublicProfileScreen';
import BookingScreen from './src/screens/customer/BookingScreen';
import RatingScreen from './src/screens/customer/RatingScreen';
import WorkerHomeScreen from './src/screens/worker/WorkerHomeScreen';
import WorkerHistoryScreen from './src/screens/worker/WorkerHistoryScreen';
import WorkerProfileScreen from './src/screens/worker/WorkerProfileScreen';
import VerificationScreen from './src/screens/worker/VerificationScreen';
import WorkerNavigationMap from './src/screens/worker/WorkerNavigationMap';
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
const SafeWorkerPublicProfileScreen = withErrorBoundary(WorkerPublicProfileScreen);
const SafeBookingScreen = withErrorBoundary(BookingScreen);
const SafeRatingScreen = withErrorBoundary(RatingScreen);
const SafeWorkerHomeScreen = withErrorBoundary(WorkerHomeScreen);
const SafeWorkerHistoryScreen = withErrorBoundary(WorkerHistoryScreen);
const SafeWorkerProfileScreen = withErrorBoundary(WorkerProfileScreen);
const SafeVerificationScreen = withErrorBoundary(VerificationScreen);
const SafeWorkerNavigationMap = withErrorBoundary(WorkerNavigationMap);
const SafeChatScreen = withErrorBoundary(ChatScreen);
// OnboardingScreen is rendered directly (not via Stack.Screen's `component`
// prop, it takes an onDone callback from RootNavigation) — left unwrapped
// here; it's still covered by the app-level ErrorBoundary as a backstop.

// Keep splash visible until we're ready
SplashScreen.preventAutoHideAsync().catch(() => {});

const Stack = createStackNavigator();
const Tab = createBottomTabNavigator();
const ONBOARDING_KEY = 'zariya_onboarding_done';

// Customer side has NO bottom tab bar (inDrive-style) — Home is the single
// primary screen, and Bookings / Profile are reached via the universal
// sidebar (CustomerSidebar) instead of tabs. The sidebar is rendered once
// here, wrapping the whole stack, so it's available from every screen.
function CustomerStack() {
  return (
    <SidebarProvider>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Home" component={SafeCustomerHomeScreen} />
        <Stack.Screen name="Bookings" component={SafeCustomerBookingsScreen} />
        <Stack.Screen name="Profile" component={SafeCustomerProfileScreen} />
        <Stack.Screen name="WorkerSelection" component={SafeWorkerSelectionScreen} />
        <Stack.Screen name="Booking" component={SafeBookingScreen} />
        <Stack.Screen name="Rating" component={SafeRatingScreen} />
        <Stack.Screen name="WorkerPublicProfile" component={SafeWorkerPublicProfileScreen} />
        <Stack.Screen name="Chat" component={SafeChatScreen} />
      </Stack.Navigator>
      <CustomerSidebar />
    </SidebarProvider>
  );
}

function WorkerTabs() {
  return (
    <Tab.Navigator screenOptions={{
      headerShown: false,
      tabBarStyle: { backgroundColor: colors.surface.darkBg, borderTopColor: colors.surface.darkAlt, paddingBottom: 5, height: 60 },
      tabBarActiveTintColor: colors.brand.default,
      tabBarInactiveTintColor: colors.text.muted,
    }}>
      <Tab.Screen name="Requests" component={SafeWorkerHomeScreen}
        options={{ tabBarLabel: 'Requests', tabBarIcon: () => <Text style={{ fontSize: 22 }}>📥</Text> }} />
      <Tab.Screen name="History" component={SafeWorkerHistoryScreen}
        options={{ tabBarLabel: 'History', tabBarIcon: () => <Text style={{ fontSize: 22 }}>📊</Text> }} />
      <Tab.Screen name="Profile" component={SafeWorkerProfileScreen}
        options={{ tabBarLabel: 'Profile', tabBarIcon: () => <Text style={{ fontSize: 22 }}>👷</Text> }} />
    </Tab.Navigator>
  );
}

function WorkerStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="WorkerTabs" component={WorkerTabs} />
      <Stack.Screen name="Verification" component={SafeVerificationScreen} />
      <Stack.Screen name="Chat" component={SafeChatScreen} />
      <Stack.Screen name="WorkerNavigationMap" component={SafeWorkerNavigationMap} />
    </Stack.Navigator>
  );
}

function AuthStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Login" component={SafeLoginScreen} />
      <Stack.Screen name="PhoneEntry" component={PhoneEntryScreen} />
      <Stack.Screen name="PhoneOtp" component={PhoneOtpScreen} />
      <Stack.Screen name="RoleSelection" component={RoleSelectionScreen} />
      <Stack.Screen name="ServiceSelection" component={ServiceSelectionScreen} />
      <Stack.Screen name="NameScreen" component={NameScreen} />
      <Stack.Screen name="AgeScreen" component={AgeScreen} />
      <Stack.Screen name="CitySelection" component={CitySelectionScreen} />
      <Stack.Screen name="CnicScreen" component={CnicScreen} />
      <Stack.Screen name="CompleteProfileCustomer" component={CompleteProfileCustomer} />
      <Stack.Screen name="CompleteProfile" component={SafeCompleteProfileScreen} />
      <Stack.Screen name="VerifyOtp" component={SafeVerifyOtpScreen} />
    </Stack.Navigator>
  );
}

function RootNavigation() {
  const { user, profile, loading } = useAuth();
  const [onboardingDone, setOnboardingDone] = useState(null);
  const [appReady, setAppReady] = useState(false);

  useEffect(() => {
    if (!user) {
      setOnboardingDone(true);
      return;
    }
    AsyncStorage.getItem(ONBOARDING_KEY)
      .then(val => setOnboardingDone(val === 'done'))
      .catch(() => setOnboardingDone(true));
  }, [user]);

  // Hide splash screen once auth + onboarding check is done
  useEffect(() => {
    const ready = !loading && (onboardingDone !== null);
    if (ready && !appReady) {
      setAppReady(true);
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [loading, onboardingDone, appReady]);

  if (loading || (user && onboardingDone === null)) {
    return <BrandSplash />;
  }

  if (!user) {
    return (
      <>
        <StatusBar barStyle="light-content" backgroundColor={colors.surface.dark} />
        <AuthStack />
      </>
    );
  }

  if (!onboardingDone) {
    return <OnboardingScreen onDone={async () => {
      try { await AsyncStorage.setItem(ONBOARDING_KEY, 'done'); } catch (_) {}
      setOnboardingDone(true);
    }} />;
  }

  // Extra guard: user logged in but profile still loading — show spinner
  // to prevent wrong stack (CustomerStack) flashing before profile arrives
  if (user && !profile) {
    return <BrandSplash />;
  }

  return (
    <>
      <StatusBar
        barStyle="light-content"
        backgroundColor={colors.surface.dark}
      />
      {profile?.role === 'worker' ? <WorkerStack /> : <CustomerStack />}
    </>
  );
}

export default function App() {
  return (
    <PostHogProvider
      apiKey={POSTHOG_API_KEY}
      options={{ host: POSTHOG_HOST }}
      autocapture={{
        // BUG FIX (Sentry-reported crash on app open): PostHogProvider sits
        // above/outside NavigationContainer in this tree (needed since
        // CallProvider and other providers also need to wrap navigation).
        // PostHog's default screen-tracking autocapture requires being
        // INSIDE NavigationContainer's context — with it outside, the very
        // first render throws "Couldn't find a navigation object" and
        // crashes the app immediately on open. Disabling just the
        // screen-tracking piece here; touch/event autocapture (unaffected
        // by navigation context) stays on. Manual posthog.screen() calls
        // can be added later inside individual screens if per-screen
        // tracking is wanted.
        captureScreens: false,
      }}
    >
      <GestureHandlerRootView style={{ flex: 1 }}>
        <ErrorBoundary>
          <ToastProvider>
            <AuthProviders>
              <QueryProvider>
                <CallProvider>
                <NavigationContainer ref={navigationRef}>
                  <RootNavigation />
                </NavigationContainer>
              </CallProvider>
              </QueryProvider>
            </AuthProviders>
          </ToastProvider>
        </ErrorBoundary>
      </GestureHandlerRootView>
    </PostHogProvider>
  );
}
