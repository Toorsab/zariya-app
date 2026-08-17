// BookingScreen.tsx — Customer booking flow (multi-step)
// Steps: Service Select → Date/Time → Address → Confirm
import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from 'react-native';
import * as Location from 'expo-location';
import { supabase } from '../../lib/supabase';
import { fetchSubServices as fetchSubServicesCached } from '../../lib/subServices';
import { useAuth } from '../../context';
import { useToast } from '../../context/ToastContext';
import { fetchPlatformSettings } from '../../lib/settings';
import { fetchServices, getServiceMeta } from '../../lib/services';
import { logSupabaseError, getUserFriendlyMessage } from '../../utils/errors';
import { colors, spacing } from '../../theme/tokens';
import { useScreenTracking } from '../../hooks/useScreenTracking';
import { Text, Button } from '../../components/ui';
import OfflineBanner from '../../components/OfflineBanner';

import BookingHeader from '../../components/customer/BookingHeader';
import BookingSuccessCard from '../../components/customer/BookingSuccessCard';
import ServiceSelectStep from '../../components/customer/bookingSteps/ServiceSelectStep';
import DateTimeStep, { TIME_SLOTS } from '../../components/customer/bookingSteps/DateTimeStep';
import AddressStep from '../../components/customer/bookingSteps/AddressStep';
import ConfirmBookingStep from '../../components/customer/bookingSteps/ConfirmBookingStep';

import type { Profile, SubService } from '../../types/domain';

// Build next 7 days starting today, with "Aaj"/"Kal"/"Parson" labels for first 3
function buildNext7Days(): Array<{ date: Date; label: string; iso: string }> {
  const days = [];
  const dayLabels = ['Aaj', 'Kal', 'Parson'];
  for (let i = 0; i < 7; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    const label = i < 3 ? dayLabels[i] : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
    days.push({ date: d, label, iso: d.toISOString().slice(0, 10) });
  }
  return days;
}

function timeSlotLabel(slotKey: string): string {
  const slot = TIME_SLOTS.find(s => s.key === slotKey);
  return slot ? `${slot.icon} ${slot.label} (${slot.range})` : '—';
}

function formatScheduledDate(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso + 'T00:00:00');
  return d.toLocaleDateString('en-PK', { weekday: 'short', day: 'numeric', month: 'short' });
}

export default function BookingScreen({ route, navigation }: any) {
  const { worker, serviceType, preSelectedSubServices, startAtStep } = route.params || {};
  const effectiveServiceType = serviceType || worker?.service_type;
  const { profile } = useAuth();
  const { showToast } = useToast();

  const hasPreSelection = Array.isArray(preSelectedSubServices) && preSelectedSubServices.length > 0;
  const initialStep = startAtStep || (hasPreSelection ? 2 : 1);
  const isInstantFlow = startAtStep === 3;
  const flowType = isInstantFlow ? 'instant' : hasPreSelection ? 'manual_preselected' : 'manual';
  const { track, reportLoaded } = useScreenTracking('Booking', {
    flow: flowType,
    worker_id: worker?.id ?? null,
  });

  // Type-safe wrapper for track function
  const trackEvent = (eventName: string, properties?: Record<string, any>) => track(eventName, properties);
  const completedRef = useRef(false);

  useEffect(() => {
    trackEvent('booking_started', { flow: flowType, start_step: initialStep });
    if (hasPreSelection) reportLoaded({ sub_service_count: preSelectedSubServices.length });
    return () => {
      if (!completedRef.current) {
        trackEvent('booking_dropped_off', { flow: flowType });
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
  const [addressCoords, setAddressCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locatingAddress, setLocatingAddress] = useState(false);
  const autoLocateAttempted = useRef(false);
  const [loading, setLoading] = useState(false);
  const [bookingDone, setBookingDone] = useState(false);
  const [minJobValue, setMinJobValue] = useState(0);
  const [next7Days] = useState(buildNext7Days);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<'morning' | 'afternoon' | 'evening' | null>(null);
  const [services, setServices] = useState<any[]>([]);

  const { icon, color: bg, accent } = getServiceMeta(services, effectiveServiceType ?? '');

  const totalPrice = selectedServices.reduce((sum, s) => sum + (s.price || 0), 0);
  const combinedName = selectedServices.map(s => s.name).join(' + ');

  useEffect(() => {
    fetchPlatformSettings()
      .then(s => {
        setMinJobValue(parseInt(s.min_job_value || '0', 10));
      })
      .catch(e => logSupabaseError({ message: (e as Error)?.message }, 'Platform settings load karte waqt'));
    fetchServices()
      .then(setServices)
      .catch(e => logSupabaseError({ message: (e as Error)?.message }, 'Services load karte waqt'));
    if (!hasPreSelection && effectiveServiceType) {
      fetchSubServices();
    }
  }, []);

  const fetchSubServices = async () => {
    if (!effectiveServiceType) return;
    setLoadingServices(true);
    const { data, error } = await fetchSubServicesCached(
      effectiveServiceType,
      'id, name, price, description, service_type, is_active, sort_order, is_general_visit'
    );
    setLoadingServices(false);
    if (logSupabaseError(error, 'Services load karte waqt')) {
      setServicesLoadError(true);
      reportLoaded({ result: 'error' });
      return;
    }
    setServicesLoadError(false);
    setSubServices(data || []);
    reportLoaded({ sub_service_count: (data || []).length });
  };

  const toggleService = (s: SubService) => {
    setSelectedServices(prev => {
      const exists = prev.some(sel => sel.id === s.id);
      if (exists) return prev.filter(sel => sel.id !== s.id);
      return [...prev, s];
    });
  };

  // Auto-fetch location on address step
  const useCurrentLocation = async () => {
    setLocatingAddress(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Location Permission Nahi Mili',
          'Address khud select karne ke liye location permission allow karein, ya neeche manually likhein.'
        );
        return;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      const results = await Location.reverseGeocodeAsync({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      });

      const place = results?.[0];
      if (!place) {
        Alert.alert('Address Nahi Mila', 'GPS se address nahi mil saka. Manually likhein.');
        return;
      }

      const parts = [
        place.name,
        place.street,
        place.district || place.subregion,
        place.city,
      ].filter(Boolean);
      const uniqueParts = parts.filter((p, i) => p !== parts[i - 1]);
      const humanAddress = uniqueParts.join(', ');

      if (humanAddress) {
        setAddress(humanAddress);
        setAddressCoords({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
      }
    } catch (err) {
      logSupabaseError(
        { message: (err as Error)?.message || 'GPS/reverse-geocode failed' },
        'BookingScreen: useCurrentLocation'
      );
      Alert.alert(
        'Location Nahi Mili',
        'GPS on hai check karein, ya address neeche manually likhein.'
      );
    } finally {
      setLocatingAddress(false);
    }
  };

  useEffect(() => {
    if (step === 3 && !autoLocateAttempted.current && !address.trim()) {
      autoLocateAttempted.current = true;
      useCurrentLocation();
    }
  }, [step]);

  const confirmBooking = async () => {
    if (!address.trim()) { Alert.alert('Error', 'Address likhna zaroori hai'); return; }
    if (address.trim().length < 8) { Alert.alert('Error', 'Address thora tafseel se likhein'); return; }
    if (selectedServices.length === 0) { Alert.alert('Error', 'Koi service select nahi ki'); return; }
    if (!isInstantFlow && (!selectedDate || !selectedSlot)) {
      Alert.alert('Error', 'Date aur time slot select karna zaroori hai');
      return;
    }

    if (minJobValue > 0 && totalPrice < minJobValue) {
      Alert.alert(
        'Price Kam Hai',
        `Is booking ki minimum price Rs. ${minJobValue} honi chahiye. Koi aur kaam add karein.`
      );
      return;
    }

    if (!profile) {
      Alert.alert('Error', 'Profile load nahi hua. Dobara koshish karein.');
      return;
    }

    setLoading(true);
    try {
      const settings = await fetchPlatformSettings();
      const commissionPct = parseFloat(settings.commission_percent || '15');
      const price = totalPrice;
      const commissionAmount = Math.round((price * commissionPct) / 100);
      const workerEarning = price - commissionAmount;

      const { error } = await supabase.from('bookings').insert({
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
        status: 'pending',
        scheduled_date: isInstantFlow ? null : selectedDate,
        scheduled_time_slot: isInstantFlow ? null : selectedSlot,
      });
      if (error) throw error;
      completedRef.current = true;
      setBookingDone(true);
      showToast('Booking confirm ho gayi!', 'success');
      trackEvent('booking_completed', {
        flow: flowType,
        price,
        commission_amount: commissionAmount,
        service_type: effectiveServiceType!,
      });
    } catch (e) {
      Alert.alert('Error', getUserFriendlyMessage(e as Error));
      trackEvent('booking_failed', { flow: flowType, error_code: (e as any)?.code || 'unknown' });
    } finally {
      setLoading(false);
    }
  };

  // SUCCESS SCREEN
  if (bookingDone) {
    return (
      <BookingSuccessCard
        worker={worker}
        combinedName={combinedName}
        totalPrice={totalPrice}
        isInstantFlow={isInstantFlow}
        selectedDate={selectedDate}
        selectedSlot={selectedSlot}
        address={address}
        accent={accent}
        formatScheduledDate={formatScheduledDate}
        timeSlotLabel={timeSlotLabel}
        onViewBookings={() => navigation.navigate('Bookings')}
        onGoHome={() => navigation.navigate('Home')}
      />
    );
  }

  // Guard: if somehow reached without a worker
  if (!worker) {
    return (
      <View style={styles.noWorkerContainer}>
        <Text style={styles.noWorkerText}>⚠️ Worker ki maloomat nahi mili</Text>
        <Button onPress={() => navigation.goBack()} fullWidth={false} style={{ paddingHorizontal: spacing.xxl }}>
          ← Wapas Jaen
        </Button>
      </View>
    );
  }

  const totalSteps = isInstantFlow ? 2 : (hasPreSelection ? 3 : 4);
  const displayStep = isInstantFlow ? step - 2 : (hasPreSelection ? step - 1 : step);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.container}>
        <OfflineBanner />
        <BookingHeader
          displayStep={displayStep}
          totalSteps={totalSteps}
          onBack={() => {
            if (step > initialStep) setStep(step - 1);
            else navigation.goBack();
          }}
          worker={worker}
          icon={icon}
          bg={bg}
          accent={accent}
        />

        <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
          {/* STEP 1 — Service multi-select */}
          {step === 1 && !hasPreSelection && (
            <ServiceSelectStep
              loadingServices={loadingServices}
              loadError={servicesLoadError}
              onRetry={fetchSubServices}
              subServices={subServices}
              selectedServices={selectedServices}
              totalPrice={totalPrice}
              accent={accent}
              bg={bg}
              onToggleService={toggleService}
              onNext={() => selectedServices.length > 0 && setStep(2)}
            />
          )}

          {/* STEP 2 — Date + Time Slot */}
          {step === 2 && (
            <DateTimeStep
              next7Days={next7Days}
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
              selectedSlot={selectedSlot}
              onSelectSlot={setSelectedSlot}
              accent={accent}
              bg={bg}
              onNext={() => selectedDate && selectedSlot && setStep(3)}
            />
          )}

          {/* STEP 3 — Address */}
          {step === 3 && (
            <AddressStep
              icon={icon}
              combinedName={combinedName}
              selectedServices={selectedServices}
              totalPrice={totalPrice}
              selectedDate={selectedDate}
              selectedSlot={selectedSlot}
              formatScheduledDate={formatScheduledDate}
              timeSlotLabel={timeSlotLabel}
              accent={accent}
              locatingAddress={locatingAddress}
              onUseCurrentLocation={useCurrentLocation}
              address={address}
              onChangeAddress={(text: string) => { setAddress(text); setAddressCoords(null); }}
              onNext={() => address.trim() && setStep(4)}
            />
          )}

          {/* STEP 4 — Confirm */}
          {step === 4 && (
            <ConfirmBookingStep
              worker={worker}
              combinedName={combinedName}
              selectedDate={selectedDate}
              selectedSlot={selectedSlot}
              formatScheduledDate={formatScheduledDate}
              timeSlotLabel={timeSlotLabel}
              address={address}
              bg={bg}
              accent={accent}
              totalPrice={totalPrice}
              minJobValue={minJobValue}
              loading={loading}
              onConfirm={confirmBooking}
            />
          )}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface.background },
  body: { flex: 1, paddingHorizontal: spacing.xl },
  noWorkerContainer: {
    flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl,
    backgroundColor: colors.surface.background,
  },
  noWorkerText: { fontSize: 16, color: colors.text.secondary, marginBottom: spacing.lg, textAlign: 'center' },
});