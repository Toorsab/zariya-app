import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View, StyleSheet,
  Alert, Switch, Dimensions
} from 'react-native';
import BottomSheet, { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { useSharedValue, useDerivedValue } from 'react-native-reanimated';
import * as Location from 'expo-location';
import OfflineBanner from '../../components/OfflineBanner';
import { supabase } from '../../lib/supabase';
import { fetchSubServices as fetchSubServicesCached } from '../../lib/subServices';
import { useAuth } from '../../context';
import { useSidebar } from '../../context/SidebarContext';
import { handleSupabaseError, logSupabaseError } from '../../utils/errors';
import { fetchServices, getServiceMeta } from '../../lib/services';
import { fetchPlatformSettings, getEnabledCities } from '../../lib/settings';
import { fetchRoute } from '../../lib/mapbox';
import { Text, LoadingState, Icon } from '../../components/ui';
import { colors, spacing, elevation } from '../../theme/tokens';
import { useScreenTracking } from '../../hooks/useScreenTracking';
import CustomerMapLayer from '../../components/customer/CustomerMapLayer';
import CustomerHomeHeader from '../../components/customer/CustomerHomeHeader';
import ActiveBookingTrackingCard from '../../components/customer/ActiveBookingTrackingCard';
import ServiceGrid from '../../components/customer/ServiceGrid';
import SubServiceList from '../../components/customer/SubServiceList';
import BookingConfirmBar from '../../components/customer/BookingConfirmBar';
import PhoneReminderSheet from '../../components/PhoneReminderSheet';
import CustomerCityPrompt from '../../components/CustomerCityPrompt';
import CityGateOverlay from '../../components/CityGateOverlay';
import { usePhoneReminderVisibility } from '../../hooks/usePhoneReminderVisibility';
import { track } from '../../utils/profiling';
import { ACTIVE_BOOKING_STATUSES } from '../../lib/bookingStatuses';

// Fallback map center when GPS isn't available yet / permission denied.
// Warkin serves Karachi & Lahore — pick based on the customer's saved city,
// default to Karachi otherwise.
// Mapbox coordinate order is [longitude, latitude] (GeoJSON convention) —
// opposite of the {latitude, longitude} object shape used elsewhere in this
// file for our own app logic (booking radius, etc.), which stays unchanged.
const CITY_CENTERS = {
  karachi: [67.0011, 24.8607],
  lahore:  [74.3587, 31.5204],
};

function CustomerHomeScreen({ navigation }) {
  const { profile, fetchProfile, updateProfileStep } = useAuth();
  const { openSidebar } = useSidebar();
  const { reportLoaded } = useScreenTracking('Home', { role: 'customer' });
  const [services, setServices] = useState([]);
  const [servicesLoading, setServicesLoading] = useState(true);
  const [servicesError, setServicesError] = useState(false);
  const [selectedService, setSelectedService] = useState(null);
  const [subServices, setSubServices] = useState([]);
  const [subServicesLoading, setSubServicesLoading] = useState(false);
  const [subServicesError, setSubServicesError] = useState(false);
  const [selectedSubServices, setSelectedSubServices] = useState([]);
  const [autoAssign, setAutoAssign] = useState(profile?.auto_assign_enabled ?? false);
  const [platformAutoAssignEnabled, setPlatformAutoAssignEnabled] = useState(true);
  const [togglingAuto, setTogglingAuto] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const { visible: phoneReminderVisible, dismiss: dismissPhoneReminder } =
    usePhoneReminderVisibility(profile?.id, !!profile?.phone);

  // Deferred city onboarding — mirrors WorkerHomeScreen.js's needsCity /
  // handleSelectCity pattern (see CustomerCityPrompt.js). Only fetches the
  // enabled-cities list when actually needed (profile has no city yet).
  const [cityOptions, setCityOptions] = useState([]);
  const [savingCity, setSavingCity] = useState(false);
  const needsCity = !!profile?.id && !profile?.city;
  useEffect(() => {
    if (!needsCity) return;
    let cancelled = false;
    fetchPlatformSettings()
      .then((s) => { if (!cancelled) setCityOptions(getEnabledCities(s)); })
      .catch(() => { if (!cancelled) setCityOptions(['Karachi', 'Lahore', 'Islamabad / Rawalpindi']); });
    return () => { cancelled = true; };
  }, [needsCity]);
  const handleSelectCity = useCallback(async (city) => {
    setSavingCity(true);
    try {
      await updateProfileStep(profile.id, { city });
    } catch (e) {
      logSupabaseError(e, 'CustomerHomeScreen.setCity');
      Alert.alert('Something Went Wrong', 'Could not save city. Please try again.');
    } finally {
      setSavingCity(false);
    }
  }, [profile?.id, updateProfileStep]);

  // ── Platform settings (loaded once, cached) ─────────────────────────────────
  const [platformSettings, setPlatformSettings] = useState({});

  // Derived constants from platform settings
  const FALLBACK_ZOOM = platformSettings?.fallback_zoom ? parseInt(platformSettings.fallback_zoom, 10) : 11;
  const LIVE_ZOOM = platformSettings?.live_zoom ? parseInt(platformSettings.live_zoom, 10) : 16;
  const LOCATION_WATCH_INTERVAL_MS = platformSettings?.location_watch_interval_ms ? parseInt(platformSettings.location_watch_interval_ms, 10) : 1500;
  const TRACKING_POLL_INTERVAL_MS = platformSettings?.tracking_poll_interval_ms ? parseInt(platformSettings.tracking_poll_interval_ms, 10) : 15000;

  // Load platform settings
  useEffect(() => {
    fetchPlatformSettings()
      .then(s => setPlatformSettings(s))
      .catch(() => {});
  }, []);

  // ── Active-booking tracking mode (map + route + ETA) ──────────────────────
  const [activeBooking, setActiveBooking] = useState(null); // null = no active booking, show normal service selection
  // EDGE CASE FIX: fetchActiveBooking() is async, so activeBooking stays
  // null (its initial value) for a brief moment on screen mount even when
  // the customer DOES have an active booking — during that gap the sheet
  // would flash the normal service-selection content before snapping into
  // tracking mode once the fetch resolves. This flag gates that first
  // render only; it does not change fetchActiveBooking's own logic at all.
  const [initialBookingCheckDone, setInitialBookingCheckDone] = useState(false);
  const [workerLocation, setWorkerLocation] = useState(null);
  const [routeCoords, setRouteCoords] = useState([]);
  const [etaMinutes, setEtaMinutes] = useState(null);
  const [distanceKm, setDistanceKm] = useState(null);
  const trackingPollRef = useRef(null);
  // Debounce for camera follow - max once per 3s when not tracking a booking
  const cameraFollowDebounceRef = useRef(false);

  // ── inDrive-style map + bottom sheet ──────────────────────────────────────
  const fallbackCenter = CITY_CENTERS[(profile?.city || '').toLowerCase()] || CITY_CENTERS.karachi;
  const [liveCoords, setLiveCoords] = useState(null); // { latitude, longitude } — the actual live dot, app-logic shape
  // BUG FIX (verified-bugs pass): pollWorkerLocation below is only recreated
  // when activeBooking's id/status/worker_id change — NOT when liveCoords
  // updates every 1.5s from the separate GPS-watch effect. That meant the
  // route/ETA calculation could freeze on a stale (or still-null) customer
  // location for the lifetime of that effect. Same fix pattern as
  // CallProvider.js's callRef — mirror the value in a ref so even a stale
  // closure reads the CURRENT value when it actually runs.
  const liveCoordsRef = useRef(null);
  useEffect(() => { liveCoordsRef.current = liveCoords; }, [liveCoords]);
  const cameraRef = useRef(null);
  const sheetRef = useRef(null);
  const locationSubscription = useRef(null);
  const hasCenteredOnce = useRef(false);
  const sheetSnapPoints = ['45%', '90%'];
  // Bottom sheet's position, live-tracked via reanimated so anything that
  // needs to sit "just above the sheet" stays correct as the user drags it
  // between snap points — a static offset computed once from the initial
  // 45% snap point (the old approach) goes stale the moment the sheet
  // moves, since gorhom/bottom-sheet animates this without re-rendering
  // the screen. animatedSheetPosition is passed into <BottomSheet> below
  // and the library keeps it updated to the sheet's current top-edge Y
  // coordinate on every frame of drag/snap.
  const screenHeight = Dimensions.get('window').height;
  const animatedSheetPosition = useSharedValue(screenHeight);
  const phoneReminderBottomOffset = useDerivedValue(
    () => screenHeight - animatedSheetPosition.value + 12
  );

  // Live-track the customer's own location on the map only — separate from
  // getCustomerLocation() below, which is a one-shot fetch used for the
  // actual booking/worker-radius logic and must stay untouched.
  useEffect(() => {
    let isMounted = true;

    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted' || !isMounted) return;

        locationSubscription.current = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.Balanced,
            timeInterval: LOCATION_WATCH_INTERVAL_MS,
            distanceInterval: 1, // meters — avoid GPS-jitter spam between ticks
          },
          (position) => {
            if (!isMounted) return;
            const next = {
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
            };
            setLiveCoords(next);

            if (!hasCenteredOnce.current) {
              hasCenteredOnce.current = true;
              cameraRef.current?.setCamera({
                centerCoordinate: [next.longitude, next.latitude],
                zoomLevel: LIVE_ZOOM,
                animationDuration: 500,
              });
            } else if (!activeBooking && !cameraFollowDebounceRef.current) {
              // Debounce camera follow: max once per 3s when NOT tracking a booking
              cameraFollowDebounceRef.current = true;
              cameraRef.current?.setCamera({
                centerCoordinate: [next.longitude, next.latitude],
                zoomLevel: LIVE_ZOOM,
                animationDuration: 800,
              });
              setTimeout(() => { cameraFollowDebounceRef.current = false; }, 3000);
            }
          }
        );
      } catch (err) {
        logSupabaseError(
          { message: err?.message || 'Live location watch failed' },
          'CustomerHome: watchPositionAsync'
        );
      }
    })();

    return () => {
      isMounted = false;
      locationSubscription.current?.remove();
    };
    // LIVE_ZOOM/LOCATION_WATCH_INTERVAL_MS come from platformSettings, which
    // can load asynchronously after this effect's first run — without these
    // in the deps, a late-arriving setting would never take effect until
    // activeBooking happened to change too.
  }, [activeBooking, LIVE_ZOOM, LOCATION_WATCH_INTERVAL_MS]);

  // Expand the sheet once a service is picked (so sub-services + buttons are
  // visible), collapse back to half-height when deselected. Also expand for
  // an active-booking tracking card, same reasoning.
  useEffect(() => {
    if (selectedService || activeBooking) {
      sheetRef.current?.snapToIndex(1);
    } else {
      sheetRef.current?.snapToIndex(0);
    }
  }, [selectedService, activeBooking]);
  // ───────────────────────────────────────────────────────────────────────

  // ── Active-booking tracking mode ──────────────────────────────────────────
  // Fetch the customer's most recent active (not yet completed/cancelled)
  // booking on mount, and keep it live via realtime — same status set
  // WorkerHomeScreen uses to decide when to push its own location. When one
  // exists, the map switches to tracking mode (worker dot + route + ETA)
  // instead of the normal service-selection sheet.
  const fetchActiveBooking = useCallback(async () => {
    if (!profile?.id) { setInitialBookingCheckDone(true); return; }
    const { data, error } = await supabase
      .from('bookings')
      .select('id, status, worker_id, service_type, worker:worker_id(name)')
      .eq('customer_id', profile.id)
      .in('status', ACTIVE_BOOKING_STATUSES)
      .order('created_at', { ascending: false })
      .limit(1);
    if (error) {
      logSupabaseError(error, 'CustomerHome: fetchActiveBooking');
      setInitialBookingCheckDone(true);
      return;
    }
    setActiveBooking((data && data[0]) || null);
    setInitialBookingCheckDone(true);
  }, [profile?.id]);

  useEffect(() => {
    fetchActiveBooking();
    if (!profile?.id) return;

    const channel = supabase
      .channel('customer-home-active-booking-' + profile.id)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'bookings', filter: `customer_id=eq.${profile.id}` },
        () => fetchActiveBooking()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile?.id, fetchActiveBooking]);

  // While there's an active booking, poll the worker's location + recompute
  // the route/ETA every ~15s (matches the worker's own push interval — no
  // point polling faster than the data actually changes).
  useEffect(() => {
    const pollWorkerLocation = async () => {
      const myCoords = liveCoordsRef.current;
      if (!activeBooking?.worker_id || !myCoords) return;
      const { data, error } = await supabase
        .rpc('get_worker_location', { p_worker_id: activeBooking.worker_id })
        .maybeSingle();
      if (error || !data?.last_lat || !data?.last_lng) return;

      const nextWorkerLocation = { latitude: data.last_lat, longitude: data.last_lng };
      setWorkerLocation(nextWorkerLocation);

      const { coordinates, durationMinutes, distanceKm: km, error: routeError } =
        await fetchRoute(myCoords, nextWorkerLocation);
      if (!routeError) {
        setRouteCoords(coordinates);
        setEtaMinutes(durationMinutes);
        setDistanceKm(km);
      }

      // Keep the camera framing both the customer and the worker.
      if (cameraRef.current) {
        const lats = [myCoords.latitude, nextWorkerLocation.latitude];
        const lngs = [myCoords.longitude, nextWorkerLocation.longitude];
        const northEast = [Math.max(...lngs), Math.max(...lats)];
        const southWest = [Math.min(...lngs), Math.min(...lats)];
        cameraRef.current.fitBounds(northEast, southWest, [100, 60, 320, 60], 800);
      }
    };

    if (activeBooking && activeBooking.status !== 'pending') {
      pollWorkerLocation(); // fetch immediately, don't wait for the first interval tick
      trackingPollRef.current = setInterval(pollWorkerLocation, TRACKING_POLL_INTERVAL_MS);
    } else {
      // No active booking, or worker not assigned/accepted yet — nothing to track.
      setWorkerLocation(null);
      setRouteCoords([]);
      setEtaMinutes(null);
      setDistanceKm(null);
    }

    return () => {
      if (trackingPollRef.current) {
        clearInterval(trackingPollRef.current);
        trackingPollRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBooking?.id, activeBooking?.status, activeBooking?.worker_id]);
  // ───────────────────────────────────────────────────────────────────────

  useEffect(() => {
    setAutoAssign(profile?.auto_assign_enabled ?? false);
  }, [profile?.auto_assign_enabled]);

  const loadServices = useCallback(() => {
    setServicesLoading(true);
    fetchServices()
      .then(data => { setServices(data); setServicesLoading(false); setServicesError(false); reportLoaded({ service_count: data.length }); })
      .catch(() => { setServicesLoading(false); setServicesError(true); reportLoaded({ result: 'error' }); });
  }, [reportLoaded]);

  useEffect(() => {
    loadServices();
    fetchPlatformSettings()
      .then(s => setPlatformAutoAssignEnabled(s.feature_auto_assign !== 'false'))
      .catch(() => {});
  }, [loadServices]);

  const selectService = async (serviceKey) => {
    setSelectedService(serviceKey);
    setSelectedSubServices([]);
    setSubServicesLoading(true);
    const { data, error } = await fetchSubServicesCached(
      serviceKey,
      'id, name, price, description, is_general_visit'
    );
    setSubServicesLoading(false);
    // UX FIX: same treatment as the services grid — inline retry instead of Alert.
    if (logSupabaseError(error, 'Sub-services load karte waqt')) {
      setSubServicesError(true);
      return;
    }
    setSubServicesError(false);
    setSubServices(data || []);
  };

  const toggleSubService = (subService) => {
    setSelectedSubServices(prev => {
      const exists = prev.some(s => s.id === subService.id);
      if (exists) return prev.filter(s => s.id !== subService.id);
      return [...prev, subService];
    });
  };

  const totalPrice = selectedSubServices.reduce((sum, s) => sum + (s.price || 0), 0);

  // ─── FEATURE 2: Get customer GPS location (best-effort, silent) ──────────
  // Returns { lat, lng } if successful, null if permission denied or GPS fails.
  // Never throws — all errors are logged quietly so booking flow is never blocked.
  // NOTE: unchanged — used only for the booking/worker-radius flow below,
  // NOT for the map display (which uses its own live watch above).
  const getCustomerLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        logSupabaseError(
          { message: 'Location permission denied — falling back to rating-based selection' },
          'CustomerHome: location for booking'
        );
        return null;
      }
      // PERFORMANCE FIX: getCurrentPositionAsync has no built-in timeout —
      // on low-end devices or weak GPS signal (common complaint: "Abhi
      // Chahiye" spinning for a very long time), this can hang 10-30+
      // seconds with nothing shown to the user. Race it against a timeout;
      // on timeout, fall back to null exactly like any other GPS failure
      // (selectBestWorker already handles null location gracefully via
      // rating-based selection).
      const position = await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('GPS timeout')), 6000)),
      ]);
      return {
        lat: position.coords.latitude,
        lng: position.coords.longitude,
      };
    } catch (err) {
      logSupabaseError(
        { message: err?.message || 'GPS fetch failed' },
        'CustomerHome: getCustomerLocation'
      );
      return null;
    }
  };
  // ─────────────────────────────────────────────────────────────────────────

  // ─── Confirm selection — ONE button, behavior driven by autoAssign ──────
  // autoAssign true  -> "Abhi Chahiye": skip worker pick, go straight to
  //                     address (step 2); server-side batch cron
  //                     (progress_booking_offer_batches) assigns a worker.
  // autoAssign false -> "Worker Choose Karo": customer picks a worker
  //                     manually from WorkerSelectionScreen.
  const confirmSelection = () => {
    if (selectedSubServices.length === 0) return;
    setConfirming(true);

    if (autoAssign) {
      navigation.navigate('Booking', {
        serviceType: selectedService,
        preSelectedSubServices: selectedSubServices,
        startAtStep: 2,
        instant: true,
      });
    } else {
      navigation.navigate('WorkerSelection', {
        serviceType: selectedService,
        selectedSubServices,
      });
    }

    setConfirming(false);
  };
  // ─────────────────────────────────────────────────────────────────────────

  const toggleAutoAssign = async (val) => {
    const previousValue = autoAssign;
    setAutoAssign(val);
    setTogglingAuto(true);
    const { error } = await supabase
      .from('profiles')
      .update({ auto_assign_enabled: val })
      .eq('id', profile.id);
    setTogglingAuto(false);
    if (error) {
      setAutoAssign(previousValue);
      handleSupabaseError(error, 'Auto-assign setting save karte waqt');
      return;
    }
    await fetchProfile(profile.id);
  };

  const handleServiceTap = (key) => {
    if (key === selectedService) {
      setSelectedService(null);
      setSelectedSubServices([]);
      setSubServices([]);
    } else {
      selectService(key);
    }
  };

  const selectedSvcMeta = getServiceMeta(services, selectedService);

  // Any booking action in progress (legacy or new buttons)
  const anyConfirming = confirming;

  const renderHandle = useCallback(() => (
    <View style={styles.sheetHandleWrap}>
      <View style={styles.sheetHandle} />
    </View>
  ), []);

  return (
    <View style={styles.container}>
      <View style={styles.offlineBannerOverlay}>
        <OfflineBanner />
      </View>

      {/* Dimmed + untappable while the city gate is up — pointerEvents
          "none" blocks every touch inside (map, sheet, service grid), and
          the opacity drop gives the "rest of the screen is out of reach"
          read without a native blur dependency. Normal/interactive once
          profile.city is saved. Mirrors WorkerHomeScreen.js's gate. */}
      <View
        style={needsCity ? styles.dimmedContent : styles.fullFlex}
        pointerEvents={needsCity ? 'none' : 'auto'}
      >
      <CustomerMapLayer
        cameraRef={cameraRef}
        fallbackCenter={fallbackCenter}
        fallbackZoom={FALLBACK_ZOOM}
        liveCoords={liveCoords}
        workerLocation={workerLocation}
        routeCoords={routeCoords}
        activeBooking={activeBooking}
      />

      {/* Non-blocking slide-up nudge — only shown when phone is missing
          (always true right after Google/Email-OTP signup). It's
          a floating card, not a modal: tapping anywhere else on screen
          (map, bottom sheet, service grid) keeps working normally.
          animatedBottomOffset keeps it pinned just above the bottom sheet
          regardless of which snap point the sheet is currently at. */}
      <PhoneReminderSheet
        visible={phoneReminderVisible}
        onPress={() => navigation.navigate('Profile', { openPhoneEdit: true })}
        onDismiss={dismissPhoneReminder}
        animatedBottomOffset={phoneReminderBottomOffset}
      />

      <BottomSheet
        ref={sheetRef}
        index={0}
        snapPoints={sheetSnapPoints}
        animatedPosition={animatedSheetPosition}
        backgroundStyle={styles.sheetBackground}
        handleComponent={renderHandle}
        style={{ elevation: 24, zIndex: 24 }}
      >
        <BottomSheetScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 40 }}
        >
          <CustomerHomeHeader name={profile?.name} onAvatarPress={openSidebar} />

          {!initialBookingCheckDone ? (
            <LoadingState fullScreen={false} message="Checking booking status..." />
          ) : activeBooking ? (
            <ActiveBookingTrackingCard
              activeBooking={activeBooking}
              etaMinutes={etaMinutes}
              distanceKm={distanceKm}
              onChatPress={() => navigation.navigate('Chat', {
                bookingId: activeBooking.id,
                otherName: activeBooking.worker?.name || 'Worker',
                otherId: activeBooking.worker_id,
                status: activeBooking.status,
                serviceType: activeBooking.service_type,
              })}
              onBookingsPress={() => navigation.navigate('Bookings')}
            />
          ) : (
            <>
              <ServiceGrid
                services={services}
                loading={servicesLoading}
                error={servicesError}
                selectedService={selectedService}
                getServiceMeta={getServiceMeta}
                onSelect={handleServiceTap}
                onRetry={loadServices}
              />

              {platformAutoAssignEnabled && (
                <View style={styles.autoCard}>
                  <Icon name="cpu" size="md" color="secondary" style={{ marginRight: spacing.md }} />
                  <View style={{ flex: 1 }}>
                    <Text variant="label">Auto-Assign Worker</Text>
                    {/* BUG FIX (autoassign-copy): caption text used to
                        flip between two different sentences depending on
                        the switch's own value, which read like the toggle
                        itself was broken/confusing (the label describing
                        a control shouldn't change when you use the
                        control). One fixed sentence now describes what the
                        feature does; the switch alone shows on/off state. */}
                    <Text variant="caption" color="secondary">
                      Let us find the best worker for you.
                    </Text>
                  </View>
                  <Switch
                    value={autoAssign}
                    onValueChange={toggleAutoAssign}
                    trackColor={{ false: colors.surface.border, true: colors.semantic.success }}
                    thumbColor={colors.text.inverse}
                    disabled={togglingAuto}
                  />
                </View>
              )}

              {selectedService && (
                <View style={styles.section}>
                  <View style={styles.sectionHeader}>
                    <Text style={{ color: colors.text.inverse, fontSize: 16, fontWeight: '800' }}>
                      <Icon name={selectedSvcMeta.iconName} size="sm" color="inverse" /> Select Work
                    </Text>
                    <Text style={{ color: colors.text.muted, fontSize: 11, fontWeight: '600' }}>
                      You can select multiple
                    </Text>
                  </View>

                  <SubServiceList
                    subServices={subServices}
                    loading={subServicesLoading}
                    error={subServicesError}
                    selectedSubServices={selectedSubServices}
                    accentColor={selectedSvcMeta.accent}
                    tintColor={selectedSvcMeta.color}
                    onToggle={toggleSubService}
                    onRetry={() => selectService(selectedService)}
                  />
                </View>
              )}

              {!selectedService && (
                <View style={styles.hintCard}>
                  <Icon name="arrow-up" size="md" color="muted" style={{ marginBottom: spacing.xs }} />
                  <Text style={{ color: colors.text.muted, fontSize: 14 }}>Select a service above</Text>
                </View>
              )}

              {selectedSubServices.length > 0 && (
                <BookingConfirmBar
                  count={selectedSubServices.length}
                  totalPrice={totalPrice}
                  accentColor={selectedSvcMeta.accent}
                  autoAssign={autoAssign}
                  confirming={anyConfirming}
                  disabled={anyConfirming}
                  onConfirm={confirmSelection}
                />
              )}
            </>
          )}
        </BottomSheetScrollView>
      </BottomSheet>
      </View>

      {/* Blocking stage — full-screen overlay, sits above the dimmed
          content above. Disappears the moment profile.city is saved and
          never reappears after that. */}
      {needsCity && cityOptions.length > 0 && (
        <CityGateOverlay>
          <CustomerCityPrompt cities={cityOptions} onSelect={handleSelectCity} saving={savingCity} />
        </CityGateOverlay>
      )}
    </View>
  );
}

export default track(CustomerHomeScreen, 'CustomerHomeScreen');

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface.darkBg },
  offlineBannerOverlay: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 20 },
  fullFlex: { flex: 1 },
  dimmedContent: { flex: 1, opacity: 0.35 },
  sheetBackground: { backgroundColor: colors.surface.darkBg, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  sheetHandleWrap: {
    alignItems: 'center', paddingVertical: 10, backgroundColor: colors.surface.darkBg,
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
  },
  sheetHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.surface.darkAlt },
  hero: { backgroundColor: colors.surface.dark, paddingHorizontal: spacing.lg, paddingBottom: 28 },
  autoCard: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface.card,
    marginHorizontal: spacing.lg, marginTop: 14, borderRadius: 14, padding: spacing.lg,
    ...elevation.flat,
  },
  section: { padding: spacing.lg },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md },
  hintCard: { margin: spacing.lg, backgroundColor: colors.surface.darkAlt, borderRadius: 16, padding: 24, alignItems: 'center' },
});