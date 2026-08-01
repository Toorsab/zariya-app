import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View, FlatList, Alert, RefreshControl, AppState, StyleSheet
} from 'react-native';
import * as Location from 'expo-location';
import OfflineBanner from '../../components/OfflineBanner';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context';
import DisputeModal from '../../components/DisputeModal';
import DeclineReasonModal from '../../components/DeclineReasonModal';
import { handleSupabaseError, logSupabaseError } from '../../utils/errors';
import { fetchServices, getServiceMeta } from '../../lib/services';
import { fetchPlatformSettings } from '../../lib/settings';
import { isChatActive, getUnreadCounts } from '../../lib/chat';
import { Text, LoadingState, ErrorState, EmptyState, Skeleton } from '../../components/ui';
import { colors, spacing } from '../../theme/tokens';
import { useScreenTracking } from '../../hooks/useScreenTracking';
import { useWorkerLocationUpdate } from '../../hooks/useWorkerLocationUpdate';
import WorkerHeader from '../../components/worker/WorkerHeader';
import AvailabilityCard from '../../components/worker/AvailabilityCard';
import VerificationStatusBanner from '../../components/worker/VerificationStatusBanner';
import WorkerJobCard from '../../components/worker/WorkerJobCard';
import OfferedJobCard from '../../components/worker/OfferedJobCard';
import ActiveJobLocationTracker from '../../components/worker/ActiveJobLocationTracker';
import BookingTimerManager from '../../components/worker/BookingTimerManager';
import { track } from '../../utils/profiling';
import { WORKER_TRACKING_STATUSES } from '../../lib/bookingStatuses';

const NEXT_STATUS = {
  pending:     { next: 'accepted',    label: 'Accept Karein',      color: colors.semantic.success, bg: colors.semantic.successLight },
  accepted:    { next: 'on_the_way',  label: '🚗 Nikal Para Hoon', color: colors.semantic.warning, bg: colors.semantic.warningLight },
  on_the_way:  { next: 'arrived',     label: '📍 Pahunch Gaya',    color: colors.semantic.purple, bg: colors.semantic.purpleLight },
  arrived:     { next: 'in_progress', label: '⚙️ Kaam Shuru',      color: colors.semantic.info, bg: colors.semantic.infoLight },
  in_progress: { next: 'completed',   label: '✔️ Kaam Mukammal',   color: colors.semantic.success, bg: colors.semantic.successLight },
};

// FEATURE: scheduled-for-later bookings (customer picked a future date/
// time in BookingScreen.js) previously went straight into the same live
// on_the_way/arrived/in_progress flow as an immediate "Abhi Chahiye"
// booking the moment they were accepted — nothing distinguished a job
// scheduled for 3 days from now from one happening right now. This queues
// them instead: while still 'accepted' and more than 2 hours from their
// scheduled time, the live-flow action button is replaced with a
// "Scheduled for X" notice. Matches the 2-hour window used by the
// server-side reminder cron (send_scheduled_booking_reminders in
// 20260725110000_scheduled_booking_reminders.sql) so the button becomes
// available at roughly the same time the worker gets notified.
const SLOT_START_HOUR = { morning: 8, afternoon: 12, evening: 17 };
const SLOT_LABELS = { morning: 'Subah (8am-12pm)', afternoon: 'Dopahar (12pm-5pm)', evening: 'Shaam (5pm-9pm)' };

function WorkerHomeScreen({ navigation }) {
  const { profile, signOut, fetchProfile } = useAuth();
  const { reportLoaded } = useScreenTracking('Home', { role: 'worker' });
  const [bookings, setBookings] = useState([]);
  // WORKER MATCHING REDESIGN: jobs currently OFFERED to this worker (they
  // haven't won yet — bookings.worker_id is still NULL for these). Kept
  // separate from `bookings` above, which now only ever holds jobs this
  // worker has actually won (worker_id = them) — booking_offers is the
  // only place a "pending offer, not yet mine" job is visible.
  const [offeredJobs, setOfferedJobs] = useState([]);
  const [offeredLoading, setOfferedLoading] = useState(true);
  const [respondingOfferId, setRespondingOfferId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  // BUG FIX: refreshing state properly managed
  const [refreshing, setRefreshing] = useState(false);
  // BUG FIX: init available from profile, but also sync when profile loads
  const [available, setAvailable] = useState(profile?.is_available ?? false);
  const [disputeBooking, setDisputeBooking] = useState(null);
  const [declineBooking, setDeclineBooking] = useState(null);
  // BUG FIX: two separate realtime effects (offers channel, bookings
  // channel) used to share this single array, both pushing into it and
  // never clearing it. Each effect's cleanup ended up removing the OTHER
  // effect's channel too (and re-removing already-removed ones), which
  // could silently drop realtime subscriptions. Each effect now owns its
  // own channel variable and removes only that one — see below.
  const prevBookingIds = useRef(new Set());
  // isMounted guard — this screen has heavy async churn (bookings fetch,
  // status updates, expiry writes, location watch) and previously had no
  // protection against setState firing after the screen was left (e.g.
  // logout mid-fetch, or a realtime event triggering a re-fetch just as
  // the worker navigates away). Same pattern as ChatScreen.js/
  // WorkerProfileScreen.js.
  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);
  const [expiryToast, setExpiryToast] = useState(null);
  const [services, setServices] = useState([]);
  const [unreadCounts, setUnreadCounts] = useState({}); // { [bookingId]: count }
  const [jobTimeoutSeconds, setJobTimeoutSeconds] = useState(3 * 60); // default 3 min
  const [platformSettings, setPlatformSettings] = useState({});

  // Derived constants from platform settings
  const QUEUE_THRESHOLD_MS = platformSettings?.queue_threshold_ms ? parseInt(platformSettings.queue_threshold_ms, 10) : 2 * 60 * 60 * 1000;

  // Helper functions using dynamic queue threshold
  function getScheduledStartMs(item) {
    if (!item.scheduled_date) return null;
    const startHour = SLOT_START_HOUR[item.scheduled_time_slot] ?? 8;
    const d = new Date(item.scheduled_date);
    d.setHours(startHour, 0, 0, 0);
    return d.getTime();
  }

  function isQueuedForLater(item) {
    if (item.status !== 'accepted') return false;
    const startMs = getScheduledStartMs(item);
    if (startMs === null) return false;
    return startMs - Date.now() > QUEUE_THRESHOLD_MS;
  }

  function formatScheduledWhen(item) {
    const d = new Date(item.scheduled_date);
    const dateStr = d.toLocaleDateString('en-PK', { day: 'numeric', month: 'short' });
    const slotLabel = SLOT_LABELS[item.scheduled_time_slot] || '';
    return `${dateStr} · ${slotLabel}`;
  }

  // Sync available state when profile changes (handles initial load)
  useEffect(() => {
    if (profile?.is_available !== undefined) {
      setAvailable(profile.is_available);
    }
  }, [profile?.is_available]);

  // BUG FIX: guard against null profile.id
  const fetchBookings = useCallback(async () => {
    if (!profile?.id) return;
    const { data, error } = await supabase
      .from('bookings')
      .select('*, customer:customer_id(name)')
      .eq('worker_id', profile.id)
      .neq('status', 'completed')
      .neq('status', 'cancelled')
      .order('created_at', { ascending: false });
    if (!isMountedRef.current) return;
    setLoading(false);
    setRefreshing(false); // BUG FIX: reset refreshing after fetch
    // UX FIX: this is the screen's primary data fetch — surface failures as
    // an inline retry state instead of an Alert (which blocked the whole
    // screen behind a popup and gave no way to retry without a full reload).
    if (logSupabaseError(error, 'Bookings load karte waqt')) {
      setError('Requests load nahi ho sakin. Internet check karein.');
      reportLoaded({ result: 'error' });
      return;
    }
    setError(null);
    setBookings(data || []);
    reportLoaded({ booking_count: (data || []).length });
    const ids = new Set((data || []).map(b => b.id));
    prevBookingIds.current = ids;
  }, [profile?.id, reportLoaded]);

  // WORKER MATCHING REDESIGN: fetch jobs currently offered to this worker
  // (booking_offers row, status='pending') that they haven't responded to
  // yet. Joined to the underlying booking for display (service, address,
  // price) and to the customer's name, same shape as fetchBookings above.
  const fetchOfferedJobs = useCallback(async () => {
    if (!profile?.id) return;
    const { data, error } = await supabase
      .from('booking_offers')
      .select('id, booking_id, offered_at, booking:booking_id(*, customer:customer_id(name))')
      .eq('worker_id', profile.id)
      .eq('status', 'pending')
      .order('offered_at', { ascending: false });
    if (!isMountedRef.current) return;
    setOfferedLoading(false);
    if (logSupabaseError(error, 'Offered jobs load karte waqt')) {
      return; // non-fatal — the main bookings list still works either way
    }
    // Defensive: a booking whose offer is still 'pending' here but has
    // already moved off 'pending' status (accepted by someone else,
    // cancelled by the customer, etc.) shouldn't be shown as offer-able —
    // the batch cron/accept RPC normally keep these in sync, but realtime
    // events can arrive slightly out of order.
    setOfferedJobs((data || []).filter(o => o.booking?.status === 'pending'));
  }, [profile?.id]);

  useEffect(() => {
    fetchOfferedJobs();
  }, [fetchOfferedJobs]);

  // Realtime: any change to this worker's offers (a new one arrives, or an
  // existing one expires because someone else won) — just refetch rather
  // than trying to patch state in place, since offers are a small list and
  // this keeps the logic simple and hard to get subtly wrong.
  useEffect(() => {
    if (!profile?.id) return;
    const channel = supabase
      .channel('worker-offers-' + profile.id)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'booking_offers', filter: `worker_id=eq.${profile.id}`,
      }, () => { fetchOfferedJobs(); })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [profile?.id, fetchOfferedJobs]);

  // Accept or reject a specific offer. Accept goes through the atomic
  // accept_booking_offer() RPC — a plain bookings.update() would be
  // rejected outright by restrict_booking_update_fields now (worker_id is
  // still NULL at this point, only that RPC's transaction-local flag is
  // allowed to flip it). "won: false" means someone else's accept beat
  // this one to it — not an error, just tell the worker plainly.
  const respondToOffer = async (offer, accept) => {
    setRespondingOfferId(offer.id);
    try {
      if (accept) {
        const { data, error } = await supabase.rpc('accept_booking_offer', { p_booking_id: offer.booking_id });
        if (handleSupabaseError(error, 'Job accept karte waqt')) return;
        if (!data?.won) {
          Alert.alert('Job Mil Gayi', 'Yeh job kisi aur worker ko mil gayi.');
        } else {
          fetchBookings();
        }
      } else {
        const { error } = await supabase.rpc('reject_booking_offer', { p_booking_id: offer.booking_id });
        handleSupabaseError(error, 'Job reject karte waqt');
      }
    } finally {
      if (isMountedRef.current) setRespondingOfferId(null);
      fetchOfferedJobs();
    }
  };

  useEffect(() => {
    fetchServices().then(setServices);
    // Force refresh — timer setting must always come from DB directly,
    // never from cache. Admin can change it anytime and it should take
    // effect on the worker's next app open, not after cache expires.
    fetchPlatformSettings(true)
      .then(s => {
        const mins = parseFloat(s.job_request_expiry_mins || '3');
        setJobTimeoutSeconds(Math.round(mins * 60));
        setPlatformSettings(s);
      })
      .catch(() => {}); // keep default on error
    fetchBookings();
  }, [fetchBookings]);

  // Realtime subscription
  useEffect(() => {
    if (!profile?.id) return;

    const channel = supabase
      .channel('worker-bookings-' + profile.id)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'bookings',
          filter: `worker_id=eq.${profile.id}`,
        },
        (payload) => {
          const newBooking = payload.new;
          if (!prevBookingIds.current.has(newBooking.id)) {
            prevBookingIds.current.add(newBooking.id);
            supabase
              .from('bookings')
              .select('*, customer:customer_id(name)')
              .eq('id', newBooking.id)
              .single()
              .then(({ data, error }) => {
                if (error) {
                  logSupabaseError(error, 'Realtime: naya booking detail fetch karte waqt');
                  return;
                }
                if (data) {
                  // Dedup by id in case of overlapping realtime events
                  setBookings(prev => {
                    if (prev.some(b => b.id === data.id)) return prev;
                    return [data, ...prev];
                  });
                  // BUG FIX: previously also called sendLocalNotification()
                  // here, which duplicated the server-triggered push
                  // notification (push_trigger migration → send-push-
                  // notification edge function) — both fired for the same
                  // event whenever the worker's app was open, showing two
                  // identical "🔔 Naya Kaam Aaya!" notifications. The server
                  // push is the single source of truth now (it also
                  // correctly reaches the worker when the app is
                  // backgrounded/closed, which this local one never could).
                }
              });
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'bookings',
          filter: `worker_id=eq.${profile.id}`,
        },
        (payload) => {
          const updated = payload.new;
          if (updated.status === 'completed' || updated.status === 'cancelled') {
            setBookings(prev => prev.filter(b => b.id !== updated.id));
          } else {
            setBookings(prev =>
              prev.map(b => b.id === updated.id ? { ...b, ...updated } : b)
            );
          }
        }
      )
      .subscribe((status, err) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          logSupabaseError(err || { message: `Realtime channel status: ${status}` }, 'Worker bookings realtime subscription');
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile?.id]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchBookings();
  };

  // ─── FEATURE 1: Location update on availability toggle ───────────────────
  // When worker goes ONLINE, silently capture their GPS and write it to
  // profiles.last_lat / last_lng / location_updated_at.
  // Best-effort: if permission denied or GPS fails, toggle still works.
  const updateWorkerLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        // Permission denied — log quietly, don't block toggle
        logSupabaseError(
          { message: 'Location permission denied — skipping location update' },
          'Worker availability toggle: location'
        );
        return;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      const { latitude, longitude } = position.coords;
      const { error: locError } = await supabase
        .from('profiles')
        .update({
          last_lat: latitude,
          last_lng: longitude,
          location_updated_at: new Date().toISOString(),
        })
        .eq('id', profile.id);

      if (locError) {
        logSupabaseError(locError, 'Worker availability toggle: saving location to profiles');
      }
    } catch (err) {
      // GPS unavailable, timeout, or any other error — log silently
      logSupabaseError(
        { message: err?.message || 'Unknown GPS error' },
        'Worker availability toggle: GPS fetch failed'
      );
    }
  };
  // ─────────────────────────────────────────────────────────────────────────

  const toggleAvailability = async (val) => {
    const previousState = available;
    setAvailable(val); // optimistic update — UI responds instantly
    const { error } = await supabase
      .from('profiles')
      .update({ is_available: val })
      .eq('id', profile.id);

    if (!isMountedRef.current) return;
    if (error) {
      setAvailable(previousState); // rollback — keep UI in sync with DB truth
      handleSupabaseError(error, 'Availability update karte waqt');
      return;
    }

    // FEATURE 1: When going online, update location in background (fire-and-forget)
    if (val === true) {
      updateWorkerLocation(); // intentionally not awaited — best-effort
    }

    fetchProfile(profile.id);
  };

  const updateStatus = async (booking, nextStatus) => {
    if (nextStatus === 'accepted') {
      Alert.alert('Confirm', `${booking.customer?.name || 'Customer'} ki booking accept karein?`, [
        { text: 'Nahi', style: 'cancel' },
        {
          text: 'Accept', style: 'default', onPress: async () => {
            // BUG FIX: symmetric guard to expireBooking's fix — without
            // .eq('status', 'pending') here, an accept tap that lands just
            // after the 30s expiry already cancelled this booking would
            // silently "revive" an already-expired request back to accepted.
            const { data, error } = await supabase
              .from('bookings')
              .update({ status: nextStatus })
              .eq('id', booking.id)
              .eq('status', 'pending')
              .select('id');
            if (!isMountedRef.current) return;
            if (handleSupabaseError(error, 'Booking accept karte waqt')) return;
            if (!data || data.length === 0) {
              Alert.alert('Expire Ho Gayi', 'Yeh request already expire ho chuki hai.');
            }
            fetchBookings();
          }
        }
      ]);
    } else {
      const { error } = await supabase.from('bookings').update({ status: nextStatus }).eq('id', booking.id);
      if (!isMountedRef.current) return;
      if (handleSupabaseError(error, 'Booking status update karte waqt')) return;
      fetchBookings();
    }
  };

  const hasActiveJob = bookings.some(b => WORKER_TRACKING_STATUSES.includes(b.status));

  const handleExpiryToast = (bookingId, actuallyExpired) => {
    if (actuallyExpired) setExpiryToast('Request expire ho gayi');
  };

  return (
    <View style={styles.container}>
      <OfflineBanner />

      {/* Isolated GPS tracker - only re-renders itself on location ticks */}
      <ActiveJobLocationTracker profile={profile} hasActiveJob={hasActiveJob} />

      {expiryToast && (
        <View style={styles.toast} pointerEvents="none">
          <Text style={{ color: colors.text.inverse, fontWeight: '700', fontSize: 13 }}>{expiryToast}</Text>
        </View>
      )}

      <WorkerHeader
        name={profile?.name}
        serviceIcon={getServiceMeta(services, profile?.service_type).icon}
        serviceType={profile?.service_type}
        onLogout={signOut}
      />

      <AvailabilityCard available={available} onToggle={toggleAvailability} />

      <VerificationStatusBanner
        status={profile?.verification_status}
        isVerified={profile?.is_verified}
        onReapply={() => navigation.navigate('Verification')}
      />

      {/* WORKER MATCHING REDESIGN: jobs offered to this worker (batch/race
          model) — separate from "Incoming Requests" below, which now only
          ever shows jobs this worker has actually won. Not gated behind
          offeredLoading with a spinner (a job offer appearing/disappearing
          quickly is normal here, unlike the main list) — just renders
          nothing when there's nothing pending. */}
      {offeredJobs.length > 0 && (
        <View style={styles.section}>
          <Text variant="h3">🔔 Naye Offers</Text>
          <View style={styles.countBadge}>
            <Text style={{ color: colors.text.inverse, fontSize: 12, fontWeight: '700' }}>{offeredJobs.length}</Text>
          </View>
        </View>
      )}
      {offeredJobs.map(offer => (
        <OfferedJobCard
          key={offer.id}
          offer={offer}
          responding={respondingOfferId === offer.id}
          onAccept={(o) => respondToOffer(o, true)}
          onReject={(o) => respondToOffer(o, false)}
        />
      ))}

      <View style={styles.section}>
        <Text variant="h3">Incoming Requests</Text>
        <View style={styles.countBadge}>
          <Text style={{ color: colors.text.inverse, fontSize: 12, fontWeight: '700' }}>{bookings.length}</Text>
        </View>
      </View>

      {loading ? (
        <Skeleton variant="bookingCard" count={3} />
      ) : error ? (
        <ErrorState fullScreen={false} message={error} onRetry={() => { setError(null); fetchBookings(); }} />
      ) : bookings.length === 0 ? (
        <EmptyState fullScreen={false} icon="📭" title="Koi request nahi abhi" desc="Online raho — request aayegi" />
      ) : (
        <BookingTimerManager
          bookings={bookings}
          jobTimeoutSeconds={jobTimeoutSeconds}
          onExpire={handleExpiryToast}
        >
          {({ remainingSeconds }) => (
            <FlatList
              data={bookings}
              keyExtractor={item => item.id}
              contentContainerStyle={{ padding: spacing.lg }}
              removeClippedSubviews
              initialNumToRender={10}
              maxToRenderPerBatch={10}
              windowSize={5}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={handleRefresh}
                  tintColor={colors.brand.default}
                  colors={[colors.brand.default]}
                />
              }
              renderItem={({ item }) => {
                const next = NEXT_STATUS[item.status];
                const queued = isQueuedForLater(item);
                return (
                  <WorkerJobCard
                    item={item}
                    queued={queued}
                    next={next}
                    remainingSeconds={remainingSeconds[item.id]}
                    unreadCount={unreadCounts[item.id]}
                    formatScheduledWhen={formatScheduledWhen}
                    onAccept={() => updateStatus(item, next.next)}
                    onChatPress={() => navigation.navigate('Chat', {
                      bookingId: item.id,
                      otherName: item.customer?.name || 'Customer',
                      otherId: item.customer_id,
                      status: item.status,
                      serviceType: item.service_type,
                    })}
                    onMapPress={() => navigation.navigate('WorkerNavigationMap', {
                      customerName: item.customer?.name || 'Customer',
                      destLat: item.address_lat ?? null,
                      destLng: item.address_lng ?? null,
                      address: item.address,
                    })}
                    onReject={() => setDeclineBooking(item)}
                    onDispute={() => setDisputeBooking(item)}
                  />
                );
              }}
            />
          )}
        </BookingTimerManager>
      )}

      <DisputeModal
        visible={!!disputeBooking}
        onClose={() => setDisputeBooking(null)}
        booking={disputeBooking || {}}
        userId={profile?.id}
        userRole="worker"
      />

      <DeclineReasonModal
        visible={!!declineBooking}
        onClose={() => setDeclineBooking(null)}
        booking={declineBooking || {}}
        onDeclined={fetchBookings}
      />
    </View>
  );
}

export default track(WorkerHomeScreen, 'WorkerHomeScreen');

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface.background },
  section: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, marginBottom: spacing.xs },
  countBadge: { backgroundColor: colors.brand.default, borderRadius: 10, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  toast: {
    position: 'absolute', top: 55, left: spacing.lg, right: spacing.lg, zIndex: 999,
    backgroundColor: colors.surface.dark, borderRadius: 12, paddingVertical: spacing.md, paddingHorizontal: spacing.lg,
    alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2, shadowRadius: 8, elevation: 6,
  },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', marginTop: 60 },
});