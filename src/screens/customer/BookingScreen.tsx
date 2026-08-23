// BookingScreen.tsx — Customer booking flow (multi-step)
// Steps: Service Select → Address → Confirm
// NOTE: the scheduled/future-booking ("Date/Time") step was removed —
// every booking is now effectively instant ("Abhi Chahiye"). See
// supabase/migrations/20260808120500_remove_scheduled_booking_feature.sql
import React, { useState, useEffect, useRef } from 'react';
import { View, ScrollView, Alert, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import * as Location from 'expo-location';
import { supabase } from '../../lib/supabase';
import { fetchSubServices as fetchSubServicesCached } from '../../lib/subServices';
import { useAuth } from '../../context';
import { useToast } from '../../context/ToastContext';
import { fetchPlatformSettings } from '../../lib/settings';
import { fetchServices, getServiceMeta } from '../../lib/services';
import { logSupabaseError, getUserFriendlyMessage } from '../../utils/errors';
import { spacing } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
import { useScreenTracking } from '../../hooks/useScreenTracking';
import { Text, Button, Icon } from '../../components/ui';
import OfflineBanner from '../../components/OfflineBanner';
import BookingHeader from '../../components/customer/BookingHeader';
import BookingSuccessCard from '../../components/customer/BookingSuccessCard';
import ServiceSelectStep from '../../components/customer/bookingSteps/ServiceSelectStep';
import AddressStep from '../../components/customer/bookingSteps/AddressStep';
import ConfirmBookingStep from '../../components/customer/bookingSteps/ConfirmBookingStep';
import type { Profile, SubService } from '../../types/domain';
export default function BookingScreen({
  route,
  navigation
}: any) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  const {
    worker,
    serviceType,
    preSelectedSubServices,
    startAtStep,
    instant
  } = route.params || {};
  const effectiveServiceType = serviceType || worker?.service_type;
  const {
    profile
  } = useAuth();
  const {
    showToast
  } = useToast();
  const hasPreSelection = Array.isArray(preSelectedSubServices) && preSelectedSubServices.length > 0;
  // Steps: 1 = Service Select, 2 = Address, 3 = Confirm (the old Date/Time
  // step is gone — see file header note).
  const initialStep = startAtStep || (hasPreSelection ? 2 : 1);
  // `instant` is passed explicitly by callers (CustomerHomeScreen's "Abhi
  // Chahiye" and auto-assign paths) purely for analytics — it no longer
  // changes which steps render, since every flow now shares the same
  // Service → Address → Confirm shape.
  const isInstantFlow = !!instant;
  const flowType = isInstantFlow ? 'instant' : hasPreSelection ? 'manual_preselected' : 'manual';
  const {
    track,
    reportLoaded
  } = useScreenTracking('Booking', {
    flow: flowType,
    worker_id: worker?.id ?? null
  });

  // Type-safe wrapper for track function
  const trackEvent = (eventName: string, properties?: Record<string, any>) => track(eventName, properties);
  const completedRef = useRef(false);
  useEffect(() => {
    trackEvent('booking_started', {
      flow: flowType,
      start_step: initialStep
    });
    if (hasPreSelection) reportLoaded({
      sub_service_count: preSelectedSubServices.length
    });
    return () => {
      if (!completedRef.current) {
        trackEvent('booking_dropped_off', {
          flow: flowType
        });
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [step, setStep] = useState(initialStep);
  const [subServices, setSubServices] = useState<SubService[]>([]);
  const [loadingServices, setLoadingServices] = useState(!hasPreSelection);
  const [servicesLoadError, setServicesLoadError] = useState(false);
  const [selectedServices, setSelectedServices] = useState<SubService[]>(hasPreSelection ? preSelectedSubServices : []);
  const [address, setAddress] = useState('');
  const [addressCoords, setAddressCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [locatingAddress, setLocatingAddress] = useState(false);
  // Set while we're forward-geocoding a manually-typed address in the
  // background, so AddressStep can show a small "finding this on the
  // map..." indicator instead of leaving the customer guessing whether
  // typing an address (vs using GPS) actually captured a real location.
  const [geocodingAddress, setGeocodingAddress] = useState(false);
  const autoLocateAttempted = useRef(false);
  // Skips the manual-geocode effect right after useCurrentLocation()
  // already set precise GPS coordinates for the same address text —
  // avoids an unnecessary duplicate geocode call.
  const skipNextGeocode = useRef(false);
  const geocodeDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [loading, setLoading] = useState(false);
  const [bookingDone, setBookingDone] = useState(false);
  const [minJobValue, setMinJobValue] = useState(0);
  const [services, setServices] = useState<any[]>([]);
  const {
    iconName,
    color: bg,
    accent
  } = getServiceMeta(services, effectiveServiceType ?? '');
  const totalPrice = selectedServices.reduce((sum, s) => sum + (s.price || 0), 0);
  // Group the flat (possibly duplicated) selectedServices array by id so we
  // can render qty suffixes ("AC Repair x2") and drive the stepper UI —
  // selectedServices itself stays flat since that's the shape submit()
  // and sub_service_ids already rely on.
  const cartItems = React.useMemo(() => {
    const byId = new Map<string, { subService: SubService; qty: number }>();
    selectedServices.forEach(s => {
      const existing = byId.get(s.id);
      if (existing) existing.qty += 1;else byId.set(s.id, {
        subService: s,
        qty: 1
      });
    });
    return Array.from(byId.values());
  }, [selectedServices]);
  const combinedName = cartItems.map(item => item.qty > 1 ? `${item.subService.name} x${item.qty}` : item.subService.name).join(' + ');
  useEffect(() => {
    fetchPlatformSettings().then(s => {
      setMinJobValue(parseInt(s.min_job_value || '0', 10));
    }).catch(e => logSupabaseError({
      message: (e as Error)?.message
    }, 'Platform settings load karte waqt'));
    fetchServices().then(setServices).catch(e => logSupabaseError({
      message: (e as Error)?.message
    }, 'Services load karte waqt'));
    if (!hasPreSelection && effectiveServiceType) {
      fetchSubServices();
    }
  }, []);
  const fetchSubServices = async () => {
    if (!effectiveServiceType) return;
    setLoadingServices(true);
    const {
      data,
      error
    } = await fetchSubServicesCached(effectiveServiceType, 'id, name, price, description, service_type, is_active, sort_order, is_general_visit, image_url, inclusions, exclusions');
    setLoadingServices(false);
    if (logSupabaseError(error, 'Services load karte waqt')) {
      setServicesLoadError(true);
      reportLoaded({
        result: 'error'
      });
      return;
    }
    setServicesLoadError(false);
    setSubServices(data || []);
    reportLoaded({
      sub_service_count: (data || []).length
    });
  };
  const setServiceQty = (s: SubService, qty: number) => {
    setSelectedServices(prev => {
      const withoutThis = prev.filter(sel => sel.id !== s.id);
      if (qty <= 0) return withoutThis;
      return [...withoutThis, ...Array(qty).fill(s)];
    });
  };

  // Auto-fetch location on address step
  const useCurrentLocation = async () => {
    setLocatingAddress(true);
    try {
      const {
        status
      } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Location Permission Needed', 'Allow location access to auto-fill your address, or type it in below.');
        return;
      }
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced
      });
      const results = await Location.reverseGeocodeAsync({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude
      });
      const place = results?.[0];
      if (!place) {
        Alert.alert("Couldn't Find Address", "We couldn't get your address from GPS. Please type it in below.");
        return;
      }
      const parts = [place.name, place.street, place.district || place.subregion, place.city].filter(Boolean);
      const uniqueParts = parts.filter((p, i) => p !== parts[i - 1]);
      const humanAddress = uniqueParts.join(', ');
      if (humanAddress) {
        skipNextGeocode.current = true;
        setAddress(humanAddress);
        setAddressCoords({
          lat: position.coords.latitude,
          lng: position.coords.longitude
        });
      }
    } catch (err) {
      logSupabaseError({
        message: (err as Error)?.message || 'GPS/reverse-geocode failed'
      }, 'BookingScreen: useCurrentLocation');
      Alert.alert("Couldn't Get Location", 'Make sure GPS is turned on, or type your address in below.');
    } finally {
      setLocatingAddress(false);
    }
  };
  useEffect(() => {
    if (step === 2 && !autoLocateAttempted.current && !address.trim()) {
      autoLocateAttempted.current = true;
      useCurrentLocation();
    }
  }, [step]);

  // Manually-typed addresses used to save with no lat/lng at all — the
  // worker only ever got the current-location path pinned on the map, so
  // a typed address left them with nothing to navigate by. This mirrors
  // "Use My Current Location" for free-typed text: after the customer
  // pauses typing, forward-geocode what they wrote (same on-device
  // geocoder expo-location already uses for reverse-geocoding above) so
  // the booking still carries real coordinates for the worker's map.
  useEffect(() => {
    if (skipNextGeocode.current) {
      skipNextGeocode.current = false;
      return;
    }
    if (geocodeDebounceRef.current) clearTimeout(geocodeDebounceRef.current);
    const trimmed = address.trim();
    if (trimmed.length < 8) {
      setAddressCoords(null);
      return;
    }
    geocodeDebounceRef.current = setTimeout(async () => {
      setGeocodingAddress(true);
      try {
        const results = await Location.geocodeAsync(trimmed);
        const hit = results?.[0];
        if (hit) {
          setAddressCoords({
            lat: hit.latitude,
            lng: hit.longitude
          });
        } else {
          setAddressCoords(null);
        }
      } catch (err) {
        // Best-effort only — a typed address without a coordinate match
        // still saves fine below, it just won't have a map pin for the
        // worker. Never block typing on this.
        logSupabaseError({
          message: (err as Error)?.message || 'Forward geocode failed'
        }, 'BookingScreen: manual address geocode');
        setAddressCoords(null);
      } finally {
        setGeocodingAddress(false);
      }
    }, 800);
    return () => {
      if (geocodeDebounceRef.current) clearTimeout(geocodeDebounceRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address]);
  const confirmBooking = async () => {
    if (!address.trim()) {
      Alert.alert('Error', 'Please enter an address');
      return;
    }
    if (address.trim().length < 8) {
      Alert.alert('Error', 'Please enter a more detailed address');
      return;
    }
    if (selectedServices.length === 0) {
      Alert.alert('Error', 'Please select at least one service');
      return;
    }
    if (minJobValue > 0 && totalPrice < minJobValue) {
      Alert.alert('Amount Too Low', `This booking must be at least Rs. ${minJobValue}. Please add another service.`);
      return;
    }
    if (!profile) {
      Alert.alert('Error', "Couldn't load your profile. Please try again.");
      return;
    }
    if (!profile.city) {
      // City is now deferred at signup (see CustomerCityPrompt.js /
      // RoleSelectionScreen.js), but the auto-assign matching function
      // (progress_booking_offer_batches()) treats a NULL customer.city_id
      // as "skip the city filter" — it would match this booking to a
      // worker in ANY city, not just the customer's own. Block booking
      // creation here rather than let that fail-open path fire silently;
      // the customer needs to set their city first (home screen prompt).
      Alert.alert('Select Your City', 'Please select your city before booking, so we can match you with workers nearby.', [{
        text: 'Cancel',
        style: 'cancel'
      }, {
        text: 'Select City',
        onPress: () => navigation.navigate('Home')
      }]);
      return;
    }
    // BUG FIX (auto-assign messaging): when the customer picks a worker
    // manually, WorkerSelectionScreen checks worker availability up front
    // and tells them plainly ("No workers available right now") before a
    // booking is ever created. The auto-assign path (no `worker` here —
    // see SubServiceSelectionScreen's instant branch) used to skip that
    // check entirely and always show "Booking confirmed!", even when zero
    // workers existed for this service/city — the customer only found out
    // much later via the 'unmatched' status. Run the same availability
    // check here so both paths communicate worker availability the same
    // way, regardless of the auto-assign toggle.
    if (!worker) {
      let availabilityQuery = supabase
        .from('profiles')
        .select('id')
        .eq('role', 'worker')
        .eq('service_type', effectiveServiceType!)
        .eq('is_available', true)
        .eq('is_verified', true);
      // Same fail-open-with-warning behavior as WorkerSelectionScreen /
      // selectBestWorker() when the customer has no city_id yet — only
      // filter by city when we actually have one, rather than turning a
      // missing city_id into a false "no workers available".
      if (profile.city_id) {
        availabilityQuery = availabilityQuery.eq('city_id', profile.city_id);
      }
      const { data: availableWorkers, error: availabilityError } = await availabilityQuery.limit(1);
      if (!availabilityError && (!availableWorkers || availableWorkers.length === 0)) {
        Alert.alert('No Workers Available', 'No workers available right now. Please check again in a little while.');
        return;
      }
    }
    setLoading(true);
    try {
      const settings = await fetchPlatformSettings();
      const commissionPct = parseFloat(settings.commission_percent || '15');
      const price = totalPrice;
      const commissionAmount = Math.round(price * commissionPct / 100);
      const workerEarning = price - commissionAmount;
      const {
        error
      } = await supabase.from('bookings').insert({
        customer_id: profile.id,
        worker_id: null,
        preferred_worker_id: worker?.id ?? null,
        service_type: effectiveServiceType!,
        address: address.trim(),
        address_lat: addressCoords?.lat ?? null,
        address_lng: addressCoords?.lng ?? null,
        description: combinedName,
        sub_service_id: selectedServices[0]?.id,
        sub_service_name: combinedName,
        sub_service_ids: selectedServices.map(s => s.id),
        price,
        commission_percent: commissionPct,
        commission_amount: commissionAmount,
        worker_earning: workerEarning,
        status: 'pending'
      });
      if (error) throw error;
      completedRef.current = true;
      setBookingDone(true);
      showToast('Booking confirmed!', 'success');
      trackEvent('booking_completed', {
        flow: flowType,
        price,
        commission_amount: commissionAmount,
        service_type: effectiveServiceType!
      });
    } catch (e) {
      Alert.alert('Error', getUserFriendlyMessage(e as Error));
      trackEvent('booking_failed', {
        flow: flowType,
        error_code: (e as any)?.code || 'unknown'
      });
    } finally {
      setLoading(false);
    }
  };

  // SUCCESS SCREEN
  if (bookingDone) {
    return <BookingSuccessCard worker={worker} combinedName={combinedName} totalPrice={totalPrice} address={address} accent={accent} onViewBookings={() => navigation.navigate('Bookings')} onGoHome={() => navigation.navigate('Home')} />;
  }

  // Guard: if somehow reached without a worker
  if (!worker) {
    return <View style={styles.noWorkerContainer}>
        <Icon name="alert-triangle" size="lg" color="muted" style={{
        marginBottom: spacing.sm
      }} />
        <Text style={styles.noWorkerText}>Worker information not found</Text>
        <Button onPress={() => navigation.goBack()} fullWidth={false} style={{
        paddingHorizontal: spacing.xxl
      }}>
          Go Back
        </Button>
      </View>;
  }
  const totalSteps = hasPreSelection ? 2 : 3;
  const displayStep = hasPreSelection ? step - 1 : step;
  return <KeyboardAvoidingView style={{
    flex: 1
  }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.container}>
        <OfflineBanner />
        <BookingHeader displayStep={displayStep} totalSteps={totalSteps} onBack={() => {
        if (step > initialStep) setStep(step - 1);else navigation.goBack();
      }} worker={worker} iconName={iconName} bg={bg} accent={accent} />

        <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
          {/* STEP 1 — Service multi-select */}
          {step === 1 && !hasPreSelection && <ServiceSelectStep loadingServices={loadingServices} loadError={servicesLoadError} onRetry={fetchSubServices} subServices={subServices} cartItems={cartItems} totalPrice={totalPrice} accent={accent} bg={bg} onQtyChange={setServiceQty} onNext={() => selectedServices.length > 0 && setStep(2)} />}

          {/* STEP 2 — Address */}
          {step === 2 && <AddressStep iconName={iconName} combinedName={combinedName} selectedServices={selectedServices} totalPrice={totalPrice} accent={accent} locatingAddress={locatingAddress} onUseCurrentLocation={useCurrentLocation} address={address} onChangeAddress={(text: string) => {
          setAddress(text);
          setAddressCoords(null);
        }} geocodingAddress={geocodingAddress} addressCoords={addressCoords} onNext={() => address.trim() && setStep(3)} />}

          {/* STEP 3 — Confirm */}
          {step === 3 && <ConfirmBookingStep worker={worker} combinedName={combinedName} address={address} bg={bg} accent={accent} totalPrice={totalPrice} minJobValue={minJobValue} loading={loading} onConfirm={confirmBooking} />}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>;
}
const createStyles = colors => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface.background
  },
  body: {
    flex: 1,
    paddingHorizontal: spacing.xl
  },
  noWorkerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    backgroundColor: colors.surface.background
  },
  noWorkerText: {
    fontSize: 16,
    color: colors.text.secondary,
    marginBottom: spacing.lg,
    textAlign: 'center'
  }
});