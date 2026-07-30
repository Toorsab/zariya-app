import React, { useState, useEffect, useRef } from 'react';
import {
  View, ScrollView, Alert, KeyboardAvoidingView, Platform, StyleSheet,
} from 'react-native';
import * as Location from 'expo-location';
import { supabase } from '../../lib/supabase';
import { fetchSubServices as fetchSubServicesCached } from '../../lib/subServices';
import { useAuth } from '../../context/AuthContext';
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

// Builds the next 7 days starting today, with "Aaj"/"Kal"/"Parson" labels
// for the first 3 and "DD MMM" for the rest.
function buildNext7Days() {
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

function timeSlotLabel(slotKey) {
  const slot = TIME_SLOTS.find(s => s.key === slotKey);
  return slot ? `${slot.icon} ${slot.label} (${slot.range})` : '—';
}

function formatScheduledDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso + 'T00:00:00');
  return d.toLocaleDateString('en-PK', { weekday: 'short', day: 'numeric', month: 'short' });
}

export default function BookingScreen({ route, navigation }) {
  // NOTE: preSelectedSubServices is now an ARRAY (multi-select support),
  // replacing the old single preSelectedSubService object.
  const { worker, serviceType, preSelectedSubServices, startAtStep } = route.params || {};
  // WORKER MATCHING REDESIGN: worker is no longer guaranteed — the two
  // auto-assign entry points (CustomerHomeScreen's handleInstantBook and
  // confirmSelection) now navigate here with worker=undefined and an
  // explicit serviceType instead, since there's no longer a single
  // pre-picked worker to derive it from. WorkerSelectionScreen and
  // WorkerPublicProfileScreen still pass a specific `worker` (the
  // customer's preference — becomes preferred_worker_id at insert, see
  // confirmBooking below), so fall back to worker.service_type there.
  const effectiveServiceType = serviceType || worker?.service_type;
  const { profile } = useAuth();
  const { showToast } = useToast();

  const hasPreSelection = Array.isArray(preSelectedSubServices) && preSelectedSubServices.length > 0;
  const initialStep = startAtStep || (hasPreSelection ? 2 : 1);
  // Instant flow (startAtStep=3): skips service selection AND date/time — 2 steps shown (address + confirm)
  // Pre-selection flow (startAtStep=2): skips service selection — 3 steps shown (date/time + address + confirm)
  // Manual flow (startAtStep=1/undefined): all 4 steps
  const isInstantFlow = startAtStep === 3;

  const flowType = isInstantFlow ? 'instant' : hasPreSelection ? 'manual_preselected' : 'manual';
  const { track, reportLoaded } = useScreenTracking('Booking', {
    flow: flowType,
    worker_id: worker?.id ?? null,
  });
  // Drop-off detection: booking_started fires once on mount; if the screen
  // unmounts (back button, tab switch, app backgrounded then navigated
  // away) before a booking was actually completed, that's a drop-off.
  // completedRef flips true only in confirmBooking's success path below.
  const completedRef = useRef(false);

  useEffect(() => {
    track('booking_started', { flow: flowType, start_step: initialStep });
    if (hasPreSelection) reportLoaded({ sub_service_count: preSelectedSubServices.length });
    return () => {
      if (!completedRef.current) {
        track('booking_dropped_off', { flow: flowType });
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [step, setStep] = useState(initialStep);
  const [subServices, setSubServices] = useState([]);
  const [loadingServices, setLoadingServices] = useState(!hasPreSelection);
  const [servicesLoadError, setServicesLoadError] = useState(false);
  // selectedServices is always an ARRAY now, whether pre-selected or chosen manually in step 1
  const [selectedServices, setSelectedServices] = useState(hasPreSelection ? preSelectedSubServices : []);
  const [address, setAddress] = useState('');
  // Coordinates captured alongside the text address, for the worker's
  // navigation map — previously fetched but discarded, now kept and saved
  // with the booking. Null if GPS wasn't available / user typed manually.
  const [addressCoords, setAddressCoords] = useState(null);
  const [locatingAddress, setLocatingAddress] = useState(false);
  const autoLocateAttempted = useRef(false); // only auto-attempt once per screen visit
  const [loading, setLoading] = useState(false);
  const [bookingDone, setBookingDone] = useState(false);
  const [minJobValue, setMinJobValue] = useState(0);
  // FEATURE: booking date + time slot
  const [next7Days] = useState(buildNext7Days);
  const [selectedDate, setSelectedDate] = useState(null); // iso date string, e.g. '2026-06-27'
  const [selectedSlot, setSelectedSlot] = useState(null); // 'morning' | 'afternoon' | 'evening'
  const [services, setServices] = useState([]);

  // getServiceMeta() already returns the safe defaults (icon='🔧', color=colors.surface.background,
  // accent=colors.brand.default) when services is empty (still loading) or the type is unknown.
  const { icon, color: bg, accent } = getServiceMeta(services, effectiveServiceType);

  const totalPrice = selectedServices.reduce((sum, s) => sum + (s.price || 0), 0);
  const combinedName = selectedServices.map(s => s.name).join(' + ');

  useEffect(() => {
    fetchPlatformSettings()
      .then(s => {
        setMinJobValue(parseInt(s.min_job_value || '0', 10));
      })
      .catch(e => logSupabaseError({ message: e?.message }, 'Platform settings load karte waqt'));
    fetchServices()
      .then(setServices)
      .catch(e => logSupabaseError({ message: e?.message }, 'Services load karte waqt'));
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
    // UX FIX: this fetch already had an inline error state (servicesLoadError)
    // but was still calling the Alert-popping handler underneath — double
    // surfacing the same failure. Now silent + inline only.
    if (logSupabaseError(error, 'Services load karte waqt')) {
      setServicesLoadError(true);
      reportLoaded({ result: 'error' });
      return;
    }
    setServicesLoadError(false);
    setSubServices(data || []);
    reportLoaded({ sub_service_count: (data || []).length });
  };

  // Multi-select toggle for step 1 (manual flow only)
  const toggleService = (s) => {
    setSelectedServices(prev => {
      const exists = prev.some(sel => sel.id === s.id);
      if (exists) return prev.filter(sel => sel.id !== s.id);
      return [...prev, s];
    });
  };

  // ── FEATURE: auto-fetch location on the address step ─────────────────────
  // Gets current GPS position and reverse-geocodes it into a human-readable
  // address, prefilling the address field. User can still edit/confirm it.
  // Handles permission-denied and GPS-off gracefully by falling back to
  // manual entry (never blocks the user, never throws to the UI).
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
      // De-dupe consecutive repeats (e.g. name === street on some devices)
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
        { message: err?.message || 'GPS/reverse-geocode failed' },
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

  // Auto-attempt once when the address step opens, but only if the address
  // field is still empty — never overwrite something the user already typed.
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
    // Date/time only required for scheduled bookings — instant flow skips this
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

    setLoading(true);
    try {
      const settings = await fetchPlatformSettings();
      const commissionPct = parseFloat(settings.commission_percent || '15');
      const price = totalPrice;
      const commissionAmount = Math.round((price * commissionPct) / 100);
      const workerEarning = price - commissionAmount;

      const { error } = await supabase.from('bookings').insert({
        customer_id: profile.id,
        // WORKER MATCHING REDESIGN: worker_id is never set at insert
        // anymore, for EITHER flow (auto-assign or manual selection) — the
        // server-side batch system (progress_booking_offer_batches +
        // accept_booking_offer RPC) is what eventually sets it, whoever
        // wins the race. If the customer picked a specific worker (via
        // WorkerSelectionScreen or a worker's public profile), that
        // preference travels as preferred_worker_id — the batch cron
        // offers this job to THAT worker alone first, and only expands to
        // its normal ranked candidate list if they don't respond in time.
        worker_id: null,
        preferred_worker_id: worker?.id ?? null,
        service_type: effectiveServiceType,
        address: address.trim(),
        // Saved so the worker's navigation map has something to point to —
        // previously fetched (for reverse-geocoding) but discarded. Null if
        // the customer typed the address manually / edited the GPS-filled
        // one (see addressCoords being cleared on manual edit above).
        address_lat: addressCoords?.lat ?? null,
        address_lng: addressCoords?.lng ?? null,
        description: combinedName,
        // sub_service_id keeps the FIRST selected id for backward compatibility
        // with existing queries/admin panel columns that expect a single uuid.
        sub_service_id: selectedServices[0]?.id,
        sub_service_name: combinedName,
        // Full list of selected sub-service ids, for accurate reporting later.
        sub_service_ids: selectedServices.map(s => s.id),
        price,
        commission_percent: commissionPct,
        commission_amount: commissionAmount,
        worker_earning: workerEarning,
        status: 'pending',
        // Instant flow has no scheduled date — worker comes immediately
        scheduled_date: isInstantFlow ? null : selectedDate,
        scheduled_time_slot: isInstantFlow ? null : selectedSlot,
      });
      if (error) throw error;
      completedRef.current = true;
      setBookingDone(true);
      showToast('Booking confirm ho gayi!', 'success');
      track('booking_completed', {
        flow: flowType,
        price,
        commission_amount: commissionAmount,
        service_type: effectiveServiceType,
      });
    } catch (e) {
      Alert.alert('Error', getUserFriendlyMessage(e));
      // Safe category only — never send the raw error message as an
      // analytics property, same reasoning as the security-phase fix to
      // handleSupabaseError (raw Postgres/backend errors can contain
      // internal schema details that shouldn't leave the app, including
      // to an analytics dashboard).
      track('booking_failed', { flow: flowType, error_code: e?.code || 'unknown' });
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

  // Guard: if this screen is somehow reached without a worker (stale nav
  // state, deep link, etc.), bail out before rendering worker.* fields below.
  // Placed after all hooks above so Rules of Hooks are never violated.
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
          {/* STEP 1 — Service multi-select (only if not pre-selected) */}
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
              onChangeAddress={(text) => { setAddress(text); setAddressCoords(null); }}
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
  body: { flex: 1, padding: spacing.lg },
  noWorkerContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xxl, backgroundColor: colors.surface.background },
  noWorkerText: { fontSize: 16, fontWeight: '700', color: colors.text.primary, marginBottom: spacing.lg, textAlign: 'center' },
});
