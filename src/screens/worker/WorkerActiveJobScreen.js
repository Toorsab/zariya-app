import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import Mapbox from '@rnmapbox/maps';
import BottomSheet, { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import * as Location from 'expo-location';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context';
import { logSupabaseError, handleSupabaseError } from '../../utils/errors';
import { fetchRoute, MAPBOX_STYLE_URL, haversineMeters } from '../../lib/mapbox';
import { getNextStatusMeta, WORKER_CANCELLABLE_STATUSES } from '../../lib/bookingStatuses';
import { isChatActive } from '../../lib/chat';
import DisputeModal from '../../components/DisputeModal';
import WorkerCancelJobModal from '../../components/worker/WorkerCancelJobModal';
import OfflineBanner from '../../components/OfflineBanner';
import { Text, Card, Icon, Button, Avatar, Badge } from '../../components/ui';
import { spacing, radii } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
import { useScreenTracking } from '../../hooks/useScreenTracking';

const LOCATION_WATCH_INTERVAL_MS = 3000;
const ROUTE_REFRESH_INTERVAL_MS = 15000;
// Straight-line distance from the destination at which the worker is
// considered to have physically arrived — triggers the on_the_way ->
// arrived transition automatically. 100m accounts for GPS drift and not
// standing exactly on the pin (parking, gate, building entrance, etc.).
const ARRIVAL_RADIUS_METERS = 100;

// Phase 3 — replaces the flow where an accepted job just sat as a row in
// WorkerHomeScreen's list with per-status buttons (On My Way / Arrived /
// Start Job / Job Complete) plus a separate Chat/View-Route row underneath.
// This screen is what the worker is auto-navigated to right after accepting
// an offer (see WorkerHomeScreen's respondToOffer), and is reachable again
// by tapping the job in "Meri Jobs". Map + bottom sheet, same shape as the
// customer's CustomerHomeScreen — the worker's own live-tracking mirror of
// that screen.
//
// Status progression is now split into automatic vs manual:
//   accepted   -> on_the_way : automatic, fires once this screen mounts
//                              (opening it *is* "heading over").
//   on_the_way -> arrived    : automatic, GPS-radius trigger — fires once
//                              the worker's live location comes within
//                              ARRIVAL_RADIUS_METERS of the destination.
//                              FOREGROUND location only (watchPositionAsync,
//                              same as the rest of this screen) — no
//                              background-location permission is requested,
//                              so this only fires while the app/screen is
//                              open, not while backgrounded.
//   arrived    -> in_progress: still a manual "Start Job" tap — physically
//                              arriving doesn't mean work has actually
//                              started, that's a judgment call GPS can't
//                              make.
//   in_progress -> completed : still a manual "Job Complete" tap (this
//                              button's label only ever appears once
//                              status is already in_progress).
// See getNextStatusMeta (src/lib/bookingStatuses.js) for the status map.
export default function WorkerActiveJobScreen({
  route,
  navigation
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  const {
    profile
  } = useAuth();
  const {
    bookingId
  } = route.params || {};
  const {
    reportLoaded
  } = useScreenTracking('WorkerActiveJob');
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [disputeVisible, setDisputeVisible] = useState(false);
  const [cancelVisible, setCancelVisible] = useState(false);
  // Guards against re-firing the same automatic status transition more than
  // once per mount — e.g. the GPS-radius check runs on every ~3s location
  // tick, but should only actually write the "arrived" status update once.
  const firedAutoTransitions = useRef(new Set());
  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const fetchBooking = useCallback(async () => {
    if (!bookingId) return;
    const {
      data,
      error
    } = await supabase.from('bookings').select('*, customer:customer_id(name)').eq('id', bookingId).single();
    if (!isMountedRef.current) return;
    setLoading(false);
    if (logSupabaseError(error, 'Active job load karte waqt')) {
      reportLoaded({
        result: 'error'
      });
      return;
    }
    setBooking(data);
    reportLoaded({
      result: 'success',
      status: data?.status
    });
    if (data && (data.status === 'completed' || data.status === 'cancelled')) {
      navigation.goBack();
    }
  }, [bookingId, reportLoaded, navigation]);
  useEffect(() => {
    fetchBooking();
  }, [fetchBooking]);

  useEffect(() => {
    if (!bookingId) return;
    const channel = supabase.channel('worker-active-job-' + bookingId).on('postgres_changes', {
      event: 'UPDATE',
      schema: 'public',
      table: 'bookings',
      filter: `id=eq.${bookingId}`
    }, payload => {
      const updated = payload.new;
      if (updated.status === 'completed' || updated.status === 'cancelled') {
        navigation.goBack();
        return;
      }
      setBooking(prev => prev ? {
        ...prev,
        ...updated
      } : prev);
    }).subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [bookingId, navigation]);

  const [myLocation, setMyLocation] = useState(null);
  const myLocationRef = useRef(null);
  useEffect(() => {
    myLocationRef.current = myLocation;
  }, [myLocation]);
  // Mirrors `booking` for the location-watch callback below, which is set
  // up once (deps: [hasDestination]) and would otherwise read a stale
  // `booking` from whatever render it was created in — same pattern as
  // myLocationRef and CustomerHomeScreen's liveCoordsRef.
  const bookingRef = useRef(null);
  useEffect(() => {
    bookingRef.current = booking;
  }, [booking]);
  const [routeCoords, setRouteCoords] = useState([]);
  const [etaMinutes, setEtaMinutes] = useState(null);
  const [distanceKm, setDistanceKm] = useState(null);
  const [loadingRoute, setLoadingRoute] = useState(true);
  const cameraRef = useRef(null);
  const watchRef = useRef(null);
  const routeIntervalRef = useRef(null);
  const hasCenteredOnce = useRef(false);
  const hasDestination = typeof booking?.address_lat === 'number' && typeof booking?.address_lng === 'number';

  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const {
          status
        } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted' || !isMounted) return;
        watchRef.current = await Location.watchPositionAsync({
          accuracy: Location.Accuracy.Balanced,
          timeInterval: LOCATION_WATCH_INTERVAL_MS,
          distanceInterval: 10
        }, position => {
          if (!isMounted) return;
          const next = {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude
          };
          setMyLocation(next);
          if (!hasCenteredOnce.current && !hasDestination) {
            hasCenteredOnce.current = true;
            cameraRef.current?.setCamera({
              centerCoordinate: [next.longitude, next.latitude],
              zoomLevel: 15,
              animationDuration: 500
            });
          }
          // on_the_way -> arrived: GPS-radius trigger. Only checked while
          // status is exactly 'on_the_way' (i.e. after the accepted ->
          // on_the_way auto-transition already fired) and only fires the
          // status write once per mount, guarded by firedAutoTransitions.
          const currentBooking = bookingRef.current;
          if (currentBooking && currentBooking.status === 'on_the_way' && typeof currentBooking.address_lat === 'number' && typeof currentBooking.address_lng === 'number' && !firedAutoTransitions.current.has('arrived')) {
            const meters = haversineMeters(next, {
              latitude: currentBooking.address_lat,
              longitude: currentBooking.address_lng
            });
            if (meters <= ARRIVAL_RADIUS_METERS) {
              firedAutoTransitions.current.add('arrived');
              autoSetStatus(currentBooking.id, 'arrived');
            }
          }
        });
      } catch (err) {
        logSupabaseError({
          message: err?.message || 'Location watch failed'
        }, 'WorkerActiveJobScreen: watchPositionAsync');
      }
    })();
    return () => {
      isMounted = false;
      watchRef.current?.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasDestination]);

  useEffect(() => {
    const updateRoute = async () => {
      const myCoords = myLocationRef.current;
      if (!myCoords || !hasDestination) return;
      const dest = {
        latitude: booking.address_lat,
        longitude: booking.address_lng
      };
      const {
        coordinates,
        durationMinutes,
        distanceKm: km,
        error
      } = await fetchRoute(myCoords, dest);
      setLoadingRoute(false);
      if (!error) {
        setRouteCoords(coordinates);
        setEtaMinutes(durationMinutes);
        setDistanceKm(km);
      }
      if (cameraRef.current) {
        const lats = [myCoords.latitude, dest.latitude];
        const lngs = [myCoords.longitude, dest.longitude];
        cameraRef.current.fitBounds([Math.max(...lngs), Math.max(...lats)], [Math.min(...lngs), Math.min(...lats)], [80, 60, 320, 60], 800);
      }
    };
    if (myLocation && hasDestination) {
      updateRoute();
      routeIntervalRef.current = setInterval(updateRoute, ROUTE_REFRESH_INTERVAL_MS);
    } else if (!hasDestination) {
      setLoadingRoute(false);
    }
    return () => {
      if (routeIntervalRef.current) clearInterval(routeIntervalRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!myLocation, hasDestination, booking?.address_lat, booking?.address_lng]);
  const destCoordinate = hasDestination ? [booking.address_lng, booking.address_lat] : null;

  const sheetRef = useRef(null);
  const sheetSnapPoints = ['38%', '85%'];
  const renderHandle = useCallback(() => <View style={styles.sheetHandleWrap}>
      <View style={styles.sheetHandle} />
    </View>, [styles]);

  // Silent version of a status write — used by automatic transitions
  // (accepted->on_the_way on mount, on_the_way->arrived on GPS radius),
  // which shouldn't show the primary button's loading spinner since the
  // worker didn't tap anything.
  const autoSetStatus = useCallback(async (bookingId, nextStatus) => {
    const {
      error
    } = await supabase.from('bookings').update({
      status: nextStatus
    }).eq('id', bookingId);
    if (error) {
      logSupabaseError(error, `WorkerActiveJobScreen: auto status -> ${nextStatus}`);
      return;
    }
    if (isMountedRef.current) {
      setBooking(prev => prev && prev.id === bookingId ? {
        ...prev,
        status: nextStatus
      } : prev);
    }
  }, []);

  // accepted -> on_the_way: fires once, as soon as the booking loads with
  // that status — opening this screen right after accepting *is* "heading
  // over", there's no separate signal to wait for.
  useEffect(() => {
    if (!booking || booking.status !== 'accepted') return;
    if (firedAutoTransitions.current.has('on_the_way')) return;
    firedAutoTransitions.current.add('on_the_way');
    autoSetStatus(booking.id, 'on_the_way');
  }, [booking, autoSetStatus]);

  const advanceStatus = async () => {
    if (!booking) return;
    const next = getNextStatusMeta(colors, booking.status);
    if (!next) return;
    setUpdatingStatus(true);
    const {
      error
    } = await supabase.from('bookings').update({
      status: next.next
    }).eq('id', booking.id);
    setUpdatingStatus(false);
    if (!isMountedRef.current) return;
    if (handleSupabaseError(error, 'Booking status update karte waqt')) return;
    if (next.next === 'completed') {
      navigation.goBack();
      return;
    }
    setBooking(prev => prev ? {
      ...prev,
      status: next.next
    } : prev);
  };

  // accepted/on_the_way are now automatic (see effects above) — the manual
  // button only ever needs to appear for the two steps GPS can't decide
  // for the worker: starting the actual work, and confirming it's done.
  const showManualButton = booking && (booking.status === 'arrived' || booking.status === 'in_progress');
  const nextStatusMeta = showManualButton ? getNextStatusMeta(colors, booking.status) : null;
  // MISSING FEATURE FIX: workers previously had no way to back out of an
  // accepted job for real-world operational risks (emergency, wrong
  // address, etc.) — only forward progress or a Dispute (for problems
  // mid-job, not a reason to end it). Scoped to accepted/on_the_way only,
  // same as WORKER_CANCELLABLE_STATUSES — once arrived/in_progress the job
  // is physically underway and backing out is a Dispute/support matter.
  const canCancel = booking && WORKER_CANCELLABLE_STATUSES.includes(booking.status);

  if (loading) {
    return <View style={styles.loadingWrap}>
        <ActivityIndicator color={colors.brand.default} size="large" />
      </View>;
  }
  if (!booking) {
    return <View style={styles.loadingWrap}>
        <Text color="secondary">Job not found.</Text>
        <Button variant="ghost" onPress={() => navigation.goBack()}>Go Back</Button>
      </View>;
  }

  return <View style={styles.container}>
      <Mapbox.MapView style={StyleSheet.absoluteFill} styleURL={MAPBOX_STYLE_URL || Mapbox.StyleURL.Dark} logoEnabled={false} attributionEnabled={false} compassEnabled={false}>
        <Mapbox.Camera ref={cameraRef} centerCoordinate={destCoordinate || [67.0011, 24.8607]} zoomLevel={hasDestination ? 12 : 5} />

        {myLocation && <Mapbox.PointAnnotation id="worker-active-job-me-dot" coordinate={[myLocation.longitude, myLocation.latitude]}>
            <View style={styles.myDotOuter}>
              <View style={styles.myDotInner} />
            </View>
          </Mapbox.PointAnnotation>}

        {destCoordinate && <Mapbox.PointAnnotation id="worker-active-job-dest-pin" coordinate={destCoordinate}>
            <View style={styles.destPinOuter}>
              <Icon name="map-pin" size="lg" color="danger" />
            </View>
          </Mapbox.PointAnnotation>}

        {routeCoords.length > 0 && <Mapbox.ShapeSource id="workerActiveJobRouteSource" shape={{
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: routeCoords.map(c => [c.longitude, c.latitude])
        }
      }}>
            <Mapbox.LineLayer id="workerActiveJobRouteLine" style={{
          lineColor: colors.brand.default,
          lineWidth: 4,
          lineCap: 'round',
          lineJoin: 'round'
        }} />
          </Mapbox.ShapeSource>}
      </Mapbox.MapView>

      <View style={styles.offlineBannerOverlay}>
        <OfflineBanner />
      </View>

      <View style={styles.topBar} pointerEvents="box-none">
        <TouchableOpacity style={styles.topBtn} onPress={() => navigation.goBack()} hitSlop={{
        top: 8,
        bottom: 8,
        left: 8,
        right: 8
      }}>
          <Icon name="chevron-left" size="md" color="primary" />
        </TouchableOpacity>
        <TouchableOpacity style={[styles.topBtn, styles.disputeBtn]} onPress={() => setDisputeVisible(true)} hitSlop={{
        top: 8,
        bottom: 8,
        left: 8,
        right: 8
      }}>
          <Icon name="alert-triangle" size="md" color="danger" />
        </TouchableOpacity>
      </View>

      <BottomSheet ref={sheetRef} index={0} snapPoints={sheetSnapPoints} backgroundStyle={styles.sheetBackground} handleComponent={renderHandle} style={{
      elevation: 24,
      zIndex: 24
    }}>
        <BottomSheetScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.sheetContent}>
          <View style={styles.customerRow}>
            <Avatar name={booking.customer?.name} size="md" />
            <View style={styles.customerTextWrap}>
              <Text variant="bodyStrong" numberOfLines={1}>{booking.customer?.name || 'Customer'}</Text>
              {booking.sub_service_name ? <Text variant="caption" color="secondary" numberOfLines={1}>{booking.sub_service_name}</Text> : null}
            </View>
            <Badge variant="info">{booking.status.replace('_', ' ').toUpperCase()}</Badge>
          </View>

          <View style={styles.addressRow}>
            <Icon name="map-pin" size="sm" color="secondary" />
            <Text variant="body" color="secondary" style={styles.addressText} numberOfLines={2}>{booking.address}</Text>
          </View>

          {loadingRoute ? <ActivityIndicator color={colors.brand.default} style={{
          marginVertical: spacing.md
        }} /> : hasDestination && etaMinutes != null && <View style={styles.etaRow}>
              <View style={styles.etaBox}>
                <Text style={styles.etaValue}>{etaMinutes} min</Text>
                <Text variant="caption" color="secondary">ETA</Text>
              </View>
              {distanceKm != null && <View style={styles.etaBox}>
                  <Text style={styles.etaValue}>{distanceKm} km</Text>
                  <Text variant="caption" color="secondary">Distance</Text>
                </View>}
            </View>}

          <Card style={styles.earningsCard}>
            <Text variant="caption" color="secondary">Your Earnings</Text>
            <Text variant="bodyStrong" style={{
            color: colors.semantic.success
          }}>
              {booking.worker_earning ? `Rs. ${booking.worker_earning}` : 'Rs. 800 – 1,500'}
            </Text>
          </Card>

          {nextStatusMeta ? <Button variant="primary" onPress={advanceStatus} loading={updatingStatus} disabled={updatingStatus} style={styles.primaryCta}>
              {nextStatusMeta.label}
            </Button> : <View style={styles.autoStatusRow}>
              <ActivityIndicator size="small" color={colors.text.secondary} />
              <Text variant="caption" color="secondary" style={{
            marginLeft: spacing.sm
          }}>
                {booking.status === 'accepted' ? 'Heading over...' : 'On the way — arrival will update automatically'}
              </Text>
            </View>}

          {isChatActive(booking.status) && <TouchableOpacity style={styles.chatBtn} onPress={() => navigation.navigate('Chat', {
          bookingId: booking.id,
          otherName: booking.customer?.name || 'Customer',
          otherId: booking.customer_id,
          status: booking.status,
          serviceType: booking.service_type
        })}>
              <Icon name="message-circle" size="sm" color="secondary" />
              <Text style={styles.chatBtnText}>Chat with Customer</Text>
            </TouchableOpacity>}

          {canCancel && <TouchableOpacity style={styles.cancelJobBtn} onPress={() => setCancelVisible(true)}>
              <Icon name="x-circle" size="sm" color="danger" />
              <Text style={styles.cancelJobBtnText}>Cancel Job</Text>
            </TouchableOpacity>}
        </BottomSheetScrollView>
      </BottomSheet>

      <DisputeModal visible={disputeVisible} onClose={() => setDisputeVisible(false)} booking={booking} userId={profile?.id} userRole="worker" />
      <WorkerCancelJobModal visible={cancelVisible} onClose={() => setCancelVisible(false)} booking={booking} onCancelled={() => navigation.goBack()} />
    </View>;
}

const createStyles = colors => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface.darkBg
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface.background
  },
  offlineBannerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20
  },
  myDotOuter: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(245,166,35,0.25)',
    alignItems: 'center',
    justifyContent: 'center'
  },
  myDotInner: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: colors.brand.default,
    borderWidth: 2,
    borderColor: colors.text.inverse
  },
  destPinOuter: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center'
  },
  topBar: {
    position: 'absolute',
    top: spacing.xl + 10,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    zIndex: 22
  },
  topBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.surface.darkCard,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.surface.darkAlt
  },
  disputeBtn: {
    borderColor: colors.semantic.danger
  },
  sheetBackground: {
    backgroundColor: colors.surface.darkBg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24
  },
  sheetHandleWrap: {
    alignItems: 'center',
    paddingVertical: 10,
    backgroundColor: colors.surface.darkBg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.surface.darkAlt
  },
  sheetContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: 40
  },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.md
  },
  customerTextWrap: {
    flex: 1,
    minWidth: 0
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xs,
    marginBottom: spacing.md
  },
  addressText: {
    flex: 1
  },
  etaRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.md
  },
  etaBox: {
    flex: 1,
    backgroundColor: colors.surface.dark,
    borderRadius: radii.md,
    padding: spacing.lg,
    alignItems: 'center'
  },
  etaValue: {
    color: colors.brand.default,
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 2
  },
  earningsCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.md,
    marginBottom: spacing.lg
  },
  primaryCta: {
    marginBottom: spacing.sm
  },
  autoStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    marginBottom: spacing.sm
  },
  chatBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    borderWidth: 1,
    borderColor: colors.surface.border
  },
  chatBtnText: {
    color: colors.text.secondary,
    fontSize: 13,
    fontWeight: '600'
  },
  cancelJobBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    marginTop: spacing.sm
  },
  cancelJobBtnText: {
    color: colors.semantic.danger,
    fontSize: 13,
    fontWeight: '600'
  }
});
