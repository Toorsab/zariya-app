import 'react-native-gesture-handler';
import React, { useEffect, useState } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Text, View, ActivityIndicator, StatusBar, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SplashScreen from 'expo-splash-screen';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import ErrorBoundary from './src/components/ErrorBoundary';

import LoginScreen from './src/screens/auth/LoginScreen';
import RegisterScreen from './src/screens/auth/RegisterScreen';
import GooglePhoneScreen from './src/screens/auth/GooglePhoneScreen';
import OnboardingScreen from './src/screens/auth/OnboardingScreen';
import CustomerHomeScreen from './src/screens/customer/CustomerHomeScreen';
import CustomerBookingsScreen from './src/screens/customer/CustomerBookingsScreen';
import CustomerProfileScreen from './src/screens/customer/CustomerProfileScreen';
import WorkersDirectoryScreen from './src/screens/customer/WorkersDirectoryScreen';
import WorkerSelectionScreen from './src/screens/customer/WorkerSelectionScreen';
import WorkerPublicProfileScreen from './src/screens/customer/WorkerPublicProfileScreen';
import BookingScreen from './src/screens/customer/BookingScreen';
import RatingScreen from './src/screens/customer/RatingScreen';
import WorkerHomeScreen from './src/screens/worker/WorkerHomeScreen';
import WorkerHistoryScreen from './src/screens/worker/WorkerHistoryScreen';
import WorkerProfileScreen from './src/screens/worker/WorkerProfileScreen';
import VerificationScreen from './src/screens/worker/VerificationScreen';

// Keep splash visible until we're ready
SplashScreen.preventAutoHideAsync().catch(() => {});

const Stack = createStackNavigator();
const Tab = createBottomTabNavigator();
const ONBOARDING_KEY = 'zariya_onboarding_done';

function CustomerTabs() {
  return (
    <Tab.Navigator screenOptions={{
      headerShown: false,
      tabBarStyle: { backgroundColor: '#111', borderTopColor: '#222', paddingBottom: 5, height: 60 },
      tabBarActiveTintColor: '#F5A623',
      tabBarInactiveTintColor: '#555',
    }}>
      <Tab.Screen name="Home" component={CustomerHomeScreen}
        options={{ tabBarLabel: 'Home', tabBarIcon: () => <Text style={{ fontSize: 22 }}>🏠</Text> }} />
      <Tab.Screen name="Directory" component={WorkersDirectoryScreen}
        options={{ tabBarLabel: 'Directory', tabBarIcon: () => <Text style={{ fontSize: 22 }}>🔍</Text> }} />
      <Tab.Screen name="Bookings" component={CustomerBookingsScreen}
        options={{ tabBarLabel: 'Bookings', tabBarIcon: () => <Text style={{ fontSize: 22 }}>📋</Text> }} />
      <Tab.Screen name="Profile" component={CustomerProfileScreen}
        options={{ tabBarLabel: 'Profile', tabBarIcon: () => <Text style={{ fontSize: 22 }}>👤</Text> }} />
    </Tab.Navigator>
  );
}

function CustomerStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="CustomerTabs" component={CustomerTabs} />
      <Stack.Screen name="WorkerSelection" component={WorkerSelectionScreen} />
      <Stack.Screen name="Booking" component={BookingScreen} />
      <Stack.Screen name="Rating" component={RatingScreen} />
      <Stack.Screen name="WorkerPublicProfile" component={WorkerPublicProfileScreen} />
    </Stack.Navigator>
  );
}

function WorkerTabs() {
  return (
    <Tab.Navigator screenOptions={{
      headerShown: false,
      tabBarStyle: { backgroundColor: '#111', borderTopColor: '#222', paddingBottom: 5, height: 60 },
      tabBarActiveTintColor: '#F5A623',
      tabBarInactiveTintColor: '#555',
    }}>
      <Tab.Screen name="Requests" component={WorkerHomeScreen}
        options={{ tabBarLabel: 'Requests', tabBarIcon: () => <Text style={{ fontSize: 22 }}>📥</Text> }} />
      <Tab.Screen name="History" component={WorkerHistoryScreen}
        options={{ tabBarLabel: 'History', tabBarIcon: () => <Text style={{ fontSize: 22 }}>📊</Text> }} />
      <Tab.Screen name="Profile" component={WorkerProfileScreen}
        options={{ tabBarLabel: 'Profile', tabBarIcon: () => <Text style={{ fontSize: 22 }}>👷</Text> }} />
    </Tab.Navigator>
  );
}

function WorkerStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="WorkerTabs" component={WorkerTabs} />
      <Stack.Screen name="Verification" component={VerificationScreen} />
    </Stack.Navigator>
  );
}

function AuthStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="Register" component={RegisterScreen} />
      <Stack.Screen name="GooglePhone" component={GooglePhoneScreen} />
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
    return (
      <View style={{ flex: 1, backgroundColor: '#0A0A0A', alignItems: 'center', justifyContent: 'center' }}>
        <StatusBar barStyle="light-content" backgroundColor="#0A0A0A" />
        <Text style={{ fontSize: 40, marginBottom: 20 }}>⚡</Text>
        <ActivityIndicator color="#F5A623" size="large" />
      </View>
    );
  }

  if (!user) {
    return (
      <>
        <StatusBar barStyle="light-content" backgroundColor="#1C1C2E" />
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

  return (
    <>
      <StatusBar
        barStyle="light-content"
        backgroundColor="#1C1C2E"
      />
      {profile?.role === 'worker' ? <WorkerStack /> : <CustomerStack />}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <NavigationContainer>
          <RootNavigation />
        </NavigationContainer>
      </AuthProvider>
    </ErrorBoundary>
  );
}
