import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  FlatList, Alert, ActivityIndicator, Switch, RefreshControl, AppState
} from 'react-native';
import * as Location from 'expo-location';
import OfflineBanner from '../../components/OfflineBanner';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import DisputeModal from '../../components/DisputeModal';
import DeclineReasonModal from '../../components/DeclineReasonModal';
import { sendLocalNotification } from '../../lib/notifications';
import { handleSupabaseError, logSupabaseError } from '../../utils/errors';
import { fetchServices, getServiceMeta } from '../../lib/services';
import { fetchPlatformSettings } from '../../lib/settings';

const NEXT_STATUS = {
  pending:     { next: 'accepted',    label: 'Accept Karein',      color: '#22C55E', bg: '#DCFCE7' },
  accepted:    { next: 'on_the_way',  label: '🚗 Nikal Para Hoon', color: '#F97316', bg: '#FEF9C3' },
  on_the_way:  { next: 'arrived',     label: '📍 Pahunch Gaya',    color: '#8B5CF6', bg: '#EDE9FE' },
  arrived:     { next: 'in_progress', label: '⚙️ Kaam Shuru',      color: '#3B82F6', bg: '#DBEAFE' },
  in_progress: { next: 'completed',   label: '✔️ Kaam Mukammal',   color: '#22C55E', bg: '#DCFCE7' },
};

// FEATURE: pending job requests auto-expire after this many seconds if the
// worker doesn't accept/reject in time.

export default function WorkerHomeScreen({ navigation }) {
  const { profile, signOut, fetchProfile } = useAuth();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  // BUG FIX: refreshing state properly managed
  const [refreshing, setRefreshing] = useState(false);
  // BUG FIX: init available from profile, but also sync when profile loads
  const [available, setAvailable] = useState(profile?.is_available ?? false);
  const [disputeBooking, setDisputeBooking] = useState(null);
  const [declineBooking, setDeclineBooking] = useState(null);
  const channelRef = useRef(null);
  const jobTimeoutSecondsRef = useRef(3 * 60);
  const prevBookingIds = useRef(new Set());
  // FEATURE: 30-second job request timer
  // remainingSeconds: { [bookingId]: number } — drives the countdown text in each card
  const [remainingSeconds, setRemainingSeconds] = useState({});
  // intervalsRef: Map<bookingId, intervalId> — one interval per pending booking,
  // so each card's countdown is independent and can be cleared individually.
  const intervalsRef = useRef(new Map());
  const [expiryToast, setExpiryToast] = useState(null);
  const [services, setServices] = useState([]);
  const [jobTimeoutSeconds, setJobTimeoutSeconds] = useState(3 * 60); // default 3 min
  // Keep ref in sync so computeRemaining (a callback) always sees current value
  useEffect(() => { jobTimeoutSecondsRef.current = jobTimeoutSeconds; }, [jobTimeoutSeconds]);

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
      .select('*, customer:customer_id(name, phone, show_phone)')
      .eq('worker_id', profile.id)
      .neq('status', 'completed')
      .neq('status', 'cancelled')
      .order('created_at', { ascending: false });
    setLoading(false);
    setRefreshing(false); // BUG FIX: reset refreshing after fetch
    if (handleSupabaseError(error, 'Bookings load karte waqt')) return;
    setBookings(data || []);
    const ids = new Set((data || []).map(b => b.id));
    prevBookingIds.current = ids;
  }, [profile?.id]);

  useEffect(() => {
    fetchServices().then(setServices);
    fetchPlatformSettings()
      .then(s => {
        const mins = parseFloat(s.job_request_expiry_mins || '3');
        setJobTimeoutSeconds(Math.round(mins * 60));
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
              .select('*, customer:customer_id(name, phone, show_phone)')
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
                  sendLocalNotification(
                    '🔔 Naya Kaam Aaya!',
                    `${data.customer?.name || 'Customer'} ne request bheji — ${data.address || ''}`
                  );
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

    channelRef.current = channel;
    return () => {
      if (channelRef.current) supabase.removeChannel(channelRef.current);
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
            const { error } = await supabase.from('bookings').update({ status: nextStatus }).eq('id', booking.id);
            if (handleSupabaseError(error, 'Booking accept karte waqt')) return;
            fetchBookings();
          }
        }
      ]);
    } else {
      const { error } = await supabase.from('bookings').update({ status: nextStatus }).eq('id', booking.id);
      if (handleSupabaseError(error, 'Booking status update karte waqt')) return;
      fetchBookings();
    }
  };

  // Worker decline flow now goes through DeclineReasonModal (see render below),
  // which requires a reason before writing status: 'cancelled' with
  // description: 'DECLINE: ' + reason.

  // FEATURE: 30-second job request timer
  // --------------------------------------------------------------
  // remaining = 30 - seconds since booking.created_at. Recomputed fresh
  // each time (rather than just decrementing a counter) so that backgrounding
  // the app and coming back doesn't drift — it's always based on the real
  // wall-clock timestamp from the server.
  const computeRemaining = useCallback((booking) => {
    const elapsed = Math.floor((Date.now() - new Date(booking.created_at).getTime()) / 1000);
    return jobTimeoutSecondsRef.current - elapsed;
  }, []);

  const expireBooking = useCallback(async (bookingId) => {
    // Stop and remove this booking's interval immediately so we don't fire twice.
    const interval = intervalsRef.current.get(bookingId);
    if (interval) {
      clearInterval(interval);
      intervalsRef.current.delete(bookingId);
    }
    const { error } = await supabase.from('bookings').update({ status: 'cancelled' }).eq('id', bookingId);
    if (error) {
      logSupabaseError(error, 'Job request auto-expire karte waqt');
      // Even if the DB update failed, still remove it from the local list so
      // the UI doesn't show a stuck 0-second timer — fetchBookings (called by
      // the realtime/refresh paths) will reconcile if it actually wasn't cancelled.
    }
    setBookings(prev => prev.filter(b => b.id !== bookingId));
    setRemainingSeconds(prev => {
      const next = { ...prev };
      delete next[bookingId];
      return next;
    });
    setExpiryToast('Request expire ho gayi');
  }, []);

  // Starts (or restarts) a 1-second interval for a single pending booking.
  const startTimerFor = useCallback((booking) => {
    // Clear any existing interval for this booking first, so we never have two.
    const existing = intervalsRef.current.get(booking.id);
    if (existing) clearInterval(existing);

    const tick = () => {
      const remaining = computeRemaining(booking);
      if (remaining <= 0) {
        expireBooking(booking.id);
        return;
      }
      setRemainingSeconds(prev => ({ ...prev, [booking.id]: remaining }));
    };

    tick(); // set initial value immediately, don't wait 1s for first render
    const interval = setInterval(tick, 1000);
    intervalsRef.current.set(booking.id, interval);
  }, [computeRemaining, expireBooking]);

  // Keep timers in sync with the current pending bookings list: start a
  // timer for any new pending booking that doesn't have one yet, and clear
  // timers for bookings that are no longer pending (accepted/removed/etc).
  useEffect(() => {
    const pendingIds = new Set(bookings.filter(b => b.status === 'pending').map(b => b.id));

    bookings.forEach(b => {
      if (b.status === 'pending' && !intervalsRef.current.has(b.id)) {
        startTimerFor(b);
      }
    });

    intervalsRef.current.forEach((interval, bookingId) => {
      if (!pendingIds.has(bookingId)) {
        clearInterval(interval);
        intervalsRef.current.delete(bookingId);
        setRemainingSeconds(prev => {
          const next = { ...prev };
          delete next[bookingId];
          return next;
        });
      }
    });
  }, [bookings, startTimerFor]);

  // On unmount: clear every active interval so none keep running in the background.
  useEffect(() => {
    return () => {
      intervalsRef.current.forEach(interval => clearInterval(interval));
      intervalsRef.current.clear();
    };
  }, []);

  // When the app comes back to the foreground, JS timers may have been
  // paused/throttled by the OS while backgrounded — recompute remaining time
  // from created_at for every still-pending booking, and immediately expire
  // any that have already run out.
  useEffect(() => {
    const handleAppStateChange = (nextState) => {
      if (nextState !== 'active') return;
      bookings.forEach(b => {
        if (b.status !== 'pending') return;
        const remaining = computeRemaining(b);
        if (remaining <= 0) {
          expireBooking(b.id);
        } else {
          setRemainingSeconds(prev => ({ ...prev, [b.id]: remaining }));
        }
      });
    };
    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => subscription.remove();
  }, [bookings, computeRemaining, expireBooking]);

  // Auto-dismiss the expiry toast after a couple seconds.
  useEffect(() => {
    if (!expiryToast) return;
    const t = setTimeout(() => setExpiryToast(null), 2500);
    return () => clearTimeout(t);
  }, [expiryToast]);

  return (
    <View style={styles.container}>
      <OfflineBanner />
      {/* Expiry toast */}
      {expiryToast && (
        <View style={styles.toast} pointerEvents="none">
          <Text style={styles.toastText}>{expiryToast}</Text>
        </View>
      )}

      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.avatarWrap}>
            <Text style={styles.avatarText}>{profile?.name?.[0]?.toUpperCase()}</Text>
          </View>
          <View>
            <Text style={styles.headerName}>{profile?.name}</Text>
            <Text style={styles.headerService}>
              {getServiceMeta(services, profile?.service_type).icon} {profile?.service_type?.replace(/_/g, ' ')}
            </Text>
          </View>
        </View>
        <TouchableOpacity style={styles.logoutBtn} onPress={signOut}>
          <Text style={styles.logoutText}>Logout</Text>
        </TouchableOpacity>
      </View>

      {/* Availability Card */}
      <View style={[styles.availCard, available ? styles.availCardOn : styles.availCardOff]}>
        <View>
          <Text style={styles.availTitle}>{available ? '🟢 Online Hoon' : '⚫ Offline Hoon'}</Text>
          <Text style={styles.availSub}>
            {available ? 'Kaam mil raha hai' : 'Abhi kaam nahi chahiye'}
          </Text>
        </View>
        <Switch
          value={available}
          onValueChange={toggleAvailability}
          trackColor={{ false: '#D1D0D8', true: '#22C55E' }}
          thumbColor="#fff"
        />
      </View>

      {/* Verification Status Banner */}
      {profile?.verification_status === 'rejected' && !profile?.is_verified && (
        <View style={styles.verifBannerRejected}>
          <Text style={styles.verifBannerIcon}>❌</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.verifBannerTitle}>Verification Reject Ho Gayi</Text>
            <Text style={styles.verifBannerBody}>
              Aapki verification reject kar di gayi hai. Dobara apply karein — CNIC photos clear honi chahiyein.
            </Text>
            <TouchableOpacity
              style={styles.verifBannerBtnRejected}
              onPress={() => navigation.navigate('Verification')}>
              <Text style={styles.verifBannerBtnRejectedText}>Dobara Apply Karein</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
      {profile?.verification_status === 'pending' && !profile?.is_verified && (
        <View style={styles.verifBannerPending}>
          <Text style={styles.verifBannerIcon}>⏳</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.verifBannerTitle}>Verification Pending</Text>
            <Text style={styles.verifBannerBody}>
              Admin review kar raha hai. Thori dair mein update milegi.
            </Text>
          </View>
        </View>
      )}

      {/* Requests heading */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Incoming Requests</Text>
        <View style={styles.countBadge}>
          <Text style={styles.countText}>{bookings.length}</Text>
        </View>
      </View>

      {loading ? (
        <ActivityIndicator color="#F5A623" size="large" style={{ marginTop: 40 }} />
      ) : bookings.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>📭</Text>
          <Text style={styles.emptyTitle}>Koi request nahi abhi</Text>
          <Text style={styles.emptyDesc}>Online raho — request aayegi</Text>
        </View>
      ) : (
        <FlatList
          data={bookings}
          keyExtractor={item => item.id}
          contentContainerStyle={{ padding: 16 }}
          removeClippedSubviews
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={5}
          refreshControl={
            // BUG FIX: use refreshing state properly
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor="#F5A623"
              colors={['#F5A623']}
            />
          }
          renderItem={({ item }) => {
            const next = NEXT_STATUS[item.status];
            return (
              <View style={styles.jobCard}>
                <View style={styles.jobTop}>
                  <View style={styles.customerWrap}>
                    <View style={styles.custAvatar}>
                      <Text style={styles.custAvatarText}>
                        {item.customer?.name?.[0]?.toUpperCase() || '?'}
                      </Text>
                    </View>
                    <View>
                      <Text style={styles.custName}>{item.customer?.name || '—'}</Text>
                      {item.customer?.show_phone !== false && item.customer?.phone ? (
                        <Text style={styles.custPhone}>📞 {item.customer.phone}</Text>
                      ) : null}
                    </View>
                  </View>
                  <View style={styles.newBadge}>
                    <Text style={styles.newBadgeText}>
                      {item.status === 'pending'
                        ? 'NEW'
                        : item.status.replace('_', ' ').toUpperCase()}
                    </Text>
                  </View>
                </View>

                <View style={styles.divider} />

                <Text style={styles.jobAddress}>📍 {item.address}</Text>
                {item.sub_service_name ? (
                  <Text style={styles.jobService}>🔧 {item.sub_service_name}</Text>
                ) : null}
                {item.price > 0 ? (
                  <Text style={styles.jobPrice}>💰 Rs. {item.price}</Text>
                ) : null}
                <Text style={styles.jobTime}>
                  {new Date(item.created_at).toLocaleString('en-PK', {
                    hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short',
                  })}
                </Text>

                {item.status === 'pending' && remainingSeconds[item.id] !== undefined && (
                  <Text style={[
                    styles.timerText,
                    remainingSeconds[item.id] <= 10 ? styles.timerTextRed : styles.timerTextAmber,
                  ]}>
                    ⏱ {remainingSeconds[item.id]} seconds mein expire ho ga
                  </Text>
                )}

                <View style={styles.earningsRow}>
                  <Text style={styles.earningsLabel}>Aapki Kamai</Text>
                  <Text style={styles.earningsVal}>
                    {item.worker_earning ? `Rs. ${item.worker_earning}` : 'Rs. 800 – 1,500'}
                  </Text>
                </View>

                {next && (
                  <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: next.bg, borderColor: next.color }]}
                    onPress={() => updateStatus(item, next.next)}>
                    <Text style={[styles.actionBtnText, { color: next.color }]}>{next.label}</Text>
                  </TouchableOpacity>
                )}
                {item.status === 'pending' && (
                  <TouchableOpacity
                    style={styles.rejectBtn}
                    onPress={() => setDeclineBooking(item)}>
                    <Text style={styles.rejectBtnText}>✕ Inkaar Karein</Text>
                  </TouchableOpacity>
                )}
                {item.status !== 'pending' && (
                  <TouchableOpacity
                    style={styles.disputeBtn}
                    onPress={() => setDisputeBooking(item)}>
                    <Text style={styles.disputeBtnText}>⚠️ Masla Hai? Dispute Raise Karein</Text>
                  </TouchableOpacity>
                )}
              </View>
            );
          }}
        />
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

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F6F2' },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 20, paddingTop: 55, paddingBottom: 16, backgroundColor: '#1C1C2E',
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarWrap: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#F5A623', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#fff', fontWeight: '800', fontSize: 18 },
  headerName: { color: '#fff', fontSize: 16, fontWeight: '700' },
  headerService: { color: '#F5A623', fontSize: 12, marginTop: 1 },
  logoutBtn: { backgroundColor: 'rgba(255,255,255,0.1)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  logoutText: { color: '#F5A623', fontSize: 12, fontWeight: '600' },
  availCard: { margin: 16, borderRadius: 16, padding: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  availCardOn: { backgroundColor: '#DCFCE7', borderWidth: 1, borderColor: '#86EFAC' },
  availCardOff: { backgroundColor: '#F3F4F6', borderWidth: 1, borderColor: '#D1D5DB' },
  availTitle: { fontSize: 15, fontWeight: '700', color: '#1C1C2E', marginBottom: 2 },
  availSub: { fontSize: 12, color: '#6B6980' },
  section: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, marginBottom: 4 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#1C1C2E' },
  countBadge: { backgroundColor: '#F5A623', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  countText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  verifBannerRejected: {
    flexDirection: 'row', gap: 12, marginHorizontal: 16, marginBottom: 16,
    backgroundColor: '#FEE2E2', borderLeftWidth: 4, borderLeftColor: '#EF4444',
    borderRadius: 12, padding: 14,
  },
  verifBannerPending: {
    flexDirection: 'row', gap: 12, marginHorizontal: 16, marginBottom: 16,
    backgroundColor: '#FEF9C3', borderLeftWidth: 4, borderLeftColor: '#F5A623',
    borderRadius: 12, padding: 14,
  },
  verifBannerIcon: { fontSize: 22 },
  verifBannerTitle: { fontSize: 14, fontWeight: '800', color: '#1C1C2E', marginBottom: 4 },
  verifBannerBody: { fontSize: 12, color: '#4B4960', lineHeight: 18 },
  verifBannerBtnRejected: {
    backgroundColor: '#EF4444', borderRadius: 10, paddingVertical: 9,
    alignItems: 'center', marginTop: 10,
  },
  verifBannerBtnRejectedText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  jobCard: { backgroundColor: '#fff', borderRadius: 18, padding: 16, marginBottom: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 2 },
  jobTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  customerWrap: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  custAvatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#1C1C2E', alignItems: 'center', justifyContent: 'center' },
  custAvatarText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  custName: { fontSize: 15, fontWeight: '700', color: '#1C1C2E' },
  custPhone: { fontSize: 12, color: '#6B6980', marginTop: 1 },
  newBadge: { backgroundColor: '#FEF3DC', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  newBadgeText: { color: '#F5A623', fontSize: 10, fontWeight: '800' },
  divider: { height: 1, backgroundColor: '#EEECEA', marginBottom: 12 },
  jobAddress: { fontSize: 13, color: '#6B6980', marginBottom: 4 },
  jobService: { fontSize: 12, color: '#1C1C2E', fontWeight: '600', marginBottom: 3 },
  jobPrice: { fontSize: 12, color: '#F5A623', fontWeight: '700', marginBottom: 6 },
  jobTime: { fontSize: 11, color: '#A09DB0', marginBottom: 12 },
  timerText: { fontSize: 12, fontWeight: '700', marginBottom: 10 },
  timerTextAmber: { color: '#F5A623' },
  timerTextRed: { color: '#EF4444' },
  toast: {
    position: 'absolute', top: 55, left: 16, right: 16, zIndex: 999,
    backgroundColor: '#1C1C2E', borderRadius: 12, paddingVertical: 12, paddingHorizontal: 16,
    alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2, shadowRadius: 8, elevation: 6,
  },
  toastText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  earningsRow: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#F7F6F2', borderRadius: 10, padding: 10, marginBottom: 12 },
  earningsLabel: { fontSize: 12, color: '#6B6980' },
  earningsVal: { fontSize: 13, fontWeight: '700', color: '#22C55E' },
  actionBtn: { borderRadius: 12, padding: 13, alignItems: 'center', marginBottom: 8, borderWidth: 1 },
  actionBtnText: { fontWeight: '700', fontSize: 14 },
  rejectBtn: { borderRadius: 12, padding: 11, alignItems: 'center', borderWidth: 1, borderColor: '#EF4444' },
  rejectBtnText: { color: '#EF4444', fontWeight: '600', fontSize: 13 },
  disputeBtn: { borderWidth: 1, borderColor: '#FECACA', backgroundColor: '#FEF2F2', borderRadius: 10, padding: 10, alignItems: 'center', marginTop: 8 },
  disputeBtnText: { color: '#EF4444', fontSize: 12, fontWeight: '600' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', marginTop: 60 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: '#1C1C2E', marginBottom: 6 },
  emptyDesc: { fontSize: 13, color: '#A09DB0' },
});
