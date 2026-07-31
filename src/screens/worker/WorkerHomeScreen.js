import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View, FlatList, Alert, RefreshControl, AppState, StyleSheet
} from 'react-native';
import * as Location from 'expo-location';
import OfflineBanner from '../../components/OfflineBanner';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import DisputeModal from '../../components/DisputeModal';
import DeclineReasonModal from '../../components/DeclineReasonModal';
import { handleSupabaseError, logSupabaseError } from '../../utils/errors';
import { fetchServices, getServiceMeta } from '../../lib/services';
import { fetchPlatformSettings } from '../../lib/settings';
import { isChatActive, getUnreadCounts } from '../../lib/chat';
import { Text, LoadingState, ErrorState, EmptyState } from '../../components/ui';
import { colors, spacing } from '../../theme/tokens';
import { useScreenTracking } from '../../hooks/useScreenTracking';
import WorkerHeader from '../../components/worker/WorkerHeader';
import AvailabilityCard from '../../components/worker/AvailabilityCard';
import VerificationStatusBanner from '../../components/worker/VerificationStatusBanner';
import WorkerJobCard from '../../components/worker/WorkerJobCard';
import OfferedJobCard from '../../components/worker/OfferedJobCard';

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
const QUEUE_THRESHOLD_MS = 2 * 60 * 60 * 1000; // 2 hours — keep in sync with the cron's window

function getScheduledStartMs(item) {
  if (!item.scheduled_date) return null;
  const startHour = SLOT_START_HOUR[item.scheduled_time_slot] ?? 8;
  const d = new Date(item.scheduled_date);
  d.setHours(startHour, 0, 0, 0);
  return d.getTime();
}

function isQueuedForLater(item) {
  if (item.status !== 'accepted') return false; // only gates the first live-flow transition
  const startMs = getScheduledStartMs(item);
  if (startMs === null) return false; // not a scheduled booking — immediate flow as before
  return startMs - Date.now() > QUEUE_THRESHOLD_MS;
}

function formatScheduledWhen(item) {
  const d = new Date(item.scheduled_date);
  const dateStr = d.toLocaleDateString('en-PK', { day: 'numeric', month: 'short' });
  const slotLabel = SLOT_LABELS[item.scheduled_time_slot] || '';
  return `${dateStr} · ${slotLabel}`;
}

// FEATURE: pending job requests auto-expire after this many seconds if the
// worker doesn't accept/reject in time.

export default function WorkerHomeScreen({ navigation }) {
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
  const channelRefs = useRef([]);
  const jobTimeoutSecondsRef = useRef(3 * 60);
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
  // FEATURE: 30-second job request timer
  // remainingSeconds: { [bookingId]: number } — drives the countdown text in each card
  const [remainingSeconds, setRemainingSeconds] = useState({});
  // intervalsRef: Map<bookingId, intervalId> — one interval per pending booking,
  // so each card's countdown is independent and can be cleared individually.
  const intervalsRef = useRef(new Map());
  const [expiryToast, setExpiryToast] = useState(null);
  const [services, setServices] = useState([]);
  const [unreadCounts, setUnreadCounts] = useState({}); // { [bookingId]: count }
  const [jobTimeoutSeconds, setJobTimeoutSeconds] = useState(3 * 60); // default 3 min
  // Keep ref in sync so computeRemaining (a callback) always sees current value
  useEffect(() => { jobTimeoutSecondsRef.current = jobTimeoutSeconds; }, [jobTimeoutSeconds]);

  // ── Live location tracking during an active job ───────────────────────────
  // Separate from updateWorkerLocation() below (which is a one-shot GPS fetch
  // on the online/offline toggle) — this pushes continuous updates to
  // profiles.last_lat/last_lng ONLY while the worker has a booking that's
  // past 'pending' (i.e. actually on the way to / at a job), so the customer's
  // Home screen tracking map can show a live-moving dot. Stops automatically
  // once no such booking exists, to avoid draining battery/data the rest of
  // the time the worker is just idly online waiting for requests.
  const activeJobWatchRef = useRef(null);
  useEffect(() => {
    const hasActiveJob = bookings.some(b =>
      ['accepted', 'on_the_way', 'arrived', 'in_progress'].includes(b.status)
    );

    if (hasActiveJob && !activeJobWatchRef.current) {
      (async () => {
        try {
          const { status } = await Location.requestForegroundPermissionsAsync();
          if (status !== 'granted') return;
          activeJobWatchRef.current = await Location.watchPositionAsync(
            {
              accuracy: Location.Accuracy.Balanced,
              timeInterval: 15000, // 15s — enough for a customer to see the dot creep closer without being excessive on battery/data
              distanceInterval: 10, // meters
            },
            async (position) => {
              const { latitude, longitude } = position.coords;
              const { error } = await supabase
                .from('profiles')
                .update({
                  last_lat: latitude,
                  last_lng: longitude,
                  location_updated_at: new Date().toISOString(),
                })
                .eq('id', profile.id);
              if (error) {
                logSupabaseError(error, 'Active-job live location update');
              }
            }
          );
        } catch (err) {
          logSupabaseError(
            { message: err?.message || 'Active-job location watch failed' },
            'WorkerHome: active job watchPositionAsync'
          );
        }
      })();
    } else if (!hasActiveJob && activeJobWatchRef.current) {
      activeJobWatchRef.current.remove();
      activeJobWatchRef.current = null;
    }

    return () => {
      // Only cleaned up on unmount — the effect body itself handles
      // starting/stopping as `bookings` changes while mounted.
    };
  }, [bookings, profile?.id]);

  useEffect(() => {
    return () => {
      activeJobWatchRef.current?.remove();
    };
  }, []);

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
  }, [profile?.id]);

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
    channelRefs.current.push(channel);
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

    channelRefs.current.push(channel);
    return () => {
      channelRefs.current.forEach(c => supabase.removeChannel(c));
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

  // Worker decline flow now goes through DeclineReasonModal (see render below),
  // which requires a reason before writing status: 'cancelled' with
  // description: 'DECLINE: ' + reason.

  // FEATURE: 30-second job request timer
  // --------------------------------------------------------------
  // remaining = jobTimeoutSeconds - seconds since booking.created_at.
  // Recomputed fresh each time (rather than just decrementing a counter) so
  // that backgrounding the app and coming back doesn't drift — it's always
  // based on the real wall-clock timestamp from the server.
  //
  // BUG FIX (job requests reported expiring instantly): if created_at comes
  // back from Postgres/PostgREST without an explicit timezone suffix (which
  // happens if the column is `timestamp` rather than `timestamptz` — worth
  // double-checking the actual column type in the DB too), JS can parse it
  // as LOCAL time instead of UTC. Pakistan is UTC+5, so that misinterpretation
  // alone adds ~5 hours (18000s) of phantom "elapsed" time — instantly
  // blowing past a 180s expiry threshold the moment a request arrives.
  // Forcing UTC parsing here regardless of whether the string already has a
  // timezone suffix or not.
  const parseAsUTC = (isoString) => {
    if (!isoString) return new Date(NaN);
    // Already has a timezone marker (Z, or +HH:MM/-HH:MM) — safe to parse as-is.
    if (/[Zz]|[+-]\d\d:?\d\d$/.test(isoString)) return new Date(isoString);
    // No timezone marker — Postgres gave us a naive timestamp that IS UTC
    // (created via `now()`/`timezone('utc', now())` server-side); append
    // 'Z' explicitly so JS doesn't guess local time instead.
    return new Date(isoString.replace(' ', 'T') + 'Z');
  };

  const computeRemaining = useCallback((booking) => {
    const elapsed = Math.floor((Date.now() - parseAsUTC(booking.created_at).getTime()) / 1000);
    return jobTimeoutSecondsRef.current - elapsed;
  }, []);

  const expireBooking = useCallback(async (bookingId) => {
    // Stop and remove this booking's interval immediately so we don't fire twice.
    const interval = intervalsRef.current.get(bookingId);
    if (interval) {
      clearInterval(interval);
      intervalsRef.current.delete(bookingId);
    }
    // BUG FIX: this update had no status guard, so if a worker tapped
    // "Accept" at nearly the same moment this 30s timer fired, whichever
    // update landed second would win — meaning this could silently
    // overwrite a just-accepted booking back to 'cancelled' with no error
    // shown to anyone. Adding .eq('status', 'pending') makes this a no-op
    // if the status already moved on, and .select() lets us tell whether
    // it actually changed anything.
    const { data, error } = await supabase
      .from('bookings')
      .update({ status: 'cancelled' })
      .eq('id', bookingId)
      .eq('status', 'pending')
      .select('id');
    if (!isMountedRef.current) return;
    if (error) {
      logSupabaseError(error, 'Job request auto-expire karte waqt');
      // Even if the DB update failed, still remove it from the local list so
      // the UI doesn't show a stuck 0-second timer — fetchBookings (called by
      // the realtime/refresh paths) will reconcile if it actually wasn't cancelled.
    } else if (!data || data.length === 0) {
      // Status had already changed (e.g. accepted right as the timer fired)
      // — this expiry is stale, don't show the "expired" toast for it.
      // fetchBookings() elsewhere will reflect whatever it actually became.
      setBookings(prev => prev.filter(b => b.id !== bookingId));
      setRemainingSeconds(prev => {
        const next = { ...prev };
        delete next[bookingId];
        return next;
      });
      return;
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

  // Refresh unread chat badges whenever the job list changes. Only active
  // (accepted → in_progress) jobs have an open chat, so we only query those.
  useEffect(() => {
    if (!profile?.id) return;
    const activeIds = bookings.filter(b => isChatActive(b.status)).map(b => b.id);
    if (activeIds.length === 0) { setUnreadCounts({}); return; }
    let alive = true;
    getUnreadCounts(activeIds, profile.id).then(({ counts }) => {
      if (alive) setUnreadCounts(counts);
    });
    return () => { alive = false; };
  }, [bookings, profile?.id]);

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

  // PERFORMANCE: stable renderItem reference (was inline arrow function
  // recreated every render). WorkerJobCard itself is React.memo'd, so rows
  // whose own props are unchanged skip re-rendering. Same logic as before.
  const renderJobItem = useCallback(({ item }) => {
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
  }, [remainingSeconds, unreadCounts, navigation]);

  return (
    <View style={styles.container}>
      <OfflineBanner />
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
        <LoadingState fullScreen={false} message="Requests load ho rahi hain..." />
      ) : error ? (
        <ErrorState fullScreen={false} message={error} onRetry={() => { setError(null); fetchBookings(); }} />
      ) : bookings.length === 0 ? (
        <EmptyState fullScreen={false} icon="📭" title="Koi request nahi abhi" desc="Online raho — request aayegi" />
      ) : (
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
          renderItem={renderJobItem}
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
