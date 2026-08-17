import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, FlatList, Alert, RefreshControl, AppState, StyleSheet } from 'react-native';
import * as Location from 'expo-location';
import OfflineBanner from '../../components/OfflineBanner';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context';
import DeclineReasonModal from '../../components/DeclineReasonModal';
import { handleSupabaseError, logSupabaseError } from '../../utils/errors';
import { fetchServices, getServiceMeta } from '../../lib/services';
import { isChatActive, getUnreadCounts } from '../../lib/chat';
import { Text, LoadingState, ErrorState, EmptyState, Skeleton, Icon } from '../../components/ui';
import { spacing } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
import { useScreenTracking } from '../../hooks/useScreenTracking';
import { useWorkerLocationUpdate } from '../../hooks/useWorkerLocationUpdate';
import WorkerHeader from '../../components/worker/WorkerHeader';
import AvailabilityCard from '../../components/worker/AvailabilityCard';
import VerificationStatusBanner from '../../components/worker/VerificationStatusBanner';
import WorkerJobCard from '../../components/worker/WorkerJobCard';
import OfferedJobCard from '../../components/worker/OfferedJobCard';
import ActiveJobLocationTracker from '../../components/worker/ActiveJobLocationTracker';
import PhoneReminderSheet from '../../components/PhoneReminderSheet';
import WorkerCityPrompt from '../../components/WorkerCityPrompt';
import CityGateOverlay from '../../components/CityGateOverlay';
import { fetchPlatformSettings, getEnabledCities } from '../../lib/settings';
import { usePhoneReminderVisibility } from '../../hooks/usePhoneReminderVisibility';
import { track } from '../../utils/profiling';
import { WORKER_TRACKING_STATUSES } from '../../lib/bookingStatuses';

function WorkerHomeScreen({
  navigation,
  route
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  const {
    profile,
    signOut,
    fetchProfile,
    updateProfileStep
  } = useAuth();
  // Deep-link precision: a notification tap resolves to
  // zariya://requests?bookingId=... (see AuthProvider.tsx + the `linking`
  // config in App.js) — React Navigation attaches bookingId to route.params
  // automatically. Used only to highlight the matching offer card below;
  // the Requests tab is already the default landing tab, so this is a
  // precision nicety, not what makes the offer visible.
  const highlightedOfferBookingId = route?.params?.bookingId ?? null;
  const {
    reportLoaded
  } = useScreenTracking('Home', {
    role: 'worker'
  });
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
  const {
    visible: phoneReminderVisible,
    dismiss: dismissPhoneReminder
  } = usePhoneReminderVisibility(profile?.id, !!profile?.phone);
  const [declineBooking, setDeclineBooking] = useState(null);

  // Deferred city onboarding — see WorkerCityPrompt. Only fetches the
  // enabled-cities list when actually needed (profile has no city yet),
  // not on every dashboard load.
  const [cityOptions, setCityOptions] = useState([]);
  const [savingCity, setSavingCity] = useState(false);
  const needsCity = !!profile?.id && !profile?.city;
  useEffect(() => {
    if (!needsCity) return;
    let cancelled = false;
    fetchPlatformSettings().then(s => {
      if (!cancelled) setCityOptions(getEnabledCities(s));
    }).catch(() => {
      if (!cancelled) setCityOptions(['Karachi', 'Lahore', 'Islamabad / Rawalpindi']);
    });
    return () => {
      cancelled = true;
    };
  }, [needsCity]);
  const handleSelectCity = useCallback(async city => {
    setSavingCity(true);
    try {
      await updateProfileStep(profile.id, {
        city
      });
    } catch (e) {
      logSupabaseError(e, 'WorkerHomeScreen.setCity');
      Alert.alert('Something Went Wrong', 'Could not save city. Please try again.');
    } finally {
      setSavingCity(false);
    }
  }, [profile?.id, updateProfileStep]);

  // PROGRESSIVE ONBOARDING: three stages after login/signup, revealed one
  // at a time instead of dumping city-picker + phone-reminder + CNIC
  // banner on screen all at once.
  //   1. 'city'  — city missing. Full-screen blocking overlay (see
  //      CityGateOverlay), rest of the dashboard dimmed + untappable.
  //   2. 'phone' — city is set but phone is still missing. Non-blocking
  //      (the reminder card's own copy says "optional, anytime" — fully
  //      blocking the job list behind it would contradict that and could
  //      make a worker miss real job offers). Job list, availability
  //      toggle etc. stay tappable; only the CNIC verification banner is
  //      deferred so it doesn't compete for attention with the phone nudge.
  //   3. 'done'  — everything shows normally, including the CNIC banner.
  const onboardingStage = needsCity ? 'city' : phoneReminderVisible ? 'phone' : 'done';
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
    return () => {
      isMountedRef.current = false;
    };
  }, []);
  const [services, setServices] = useState([]);
  const [unreadCounts, setUnreadCounts] = useState({}); // { [bookingId]: count }

  // GAP FIX: unreadCounts was declared but nothing ever called
  // getUnreadCounts() to populate it, so the chat unread badge on
  // WorkerJobCard never showed a number. Same pattern as
  // CustomerBookingsScreen — refresh whenever the booking list changes.
  useEffect(() => {
    if (!profile?.id) return;
    const activeIds = bookings.filter(b => isChatActive(b.status)).map(b => b.id);
    if (activeIds.length === 0) {
      setUnreadCounts({});
      return;
    }
    let alive = true;
    getUnreadCounts(activeIds, profile.id).then(({
      counts
    }) => {
      if (alive) setUnreadCounts(counts);
    });
    return () => {
      alive = false;
    };
  }, [bookings, profile?.id]);

  // Sync available state when profile changes (handles initial load)
  useEffect(() => {
    if (profile?.is_available !== undefined) {
      setAvailable(profile.is_available);
    }
  }, [profile?.is_available]);

  // BUG FIX: guard against null profile.id
  const fetchBookings = useCallback(async () => {
    if (!profile?.id) return;
    const {
      data,
      error
    } = await supabase.from('bookings').select('*, customer:customer_id(name)').eq('worker_id', profile.id).neq('status', 'completed').neq('status', 'cancelled').order('created_at', {
      ascending: false
    });
    if (!isMountedRef.current) return;
    setLoading(false);
    setRefreshing(false); // BUG FIX: reset refreshing after fetch
    // UX FIX: this is the screen's primary data fetch — surface failures as
    // an inline retry state instead of an Alert (which blocked the whole
    // screen behind a popup and gave no way to retry without a full reload).
    if (logSupabaseError(error, 'Bookings load karte waqt')) {
      setError('Could not load requests. Please check your internet.');
      reportLoaded({
        result: 'error'
      });
      return;
    }
    setError(null);
    setBookings(data || []);
    reportLoaded({
      booking_count: (data || []).length
    });
    const ids = new Set((data || []).map(b => b.id));
    prevBookingIds.current = ids;
  }, [profile?.id, reportLoaded]);

  // WORKER MATCHING REDESIGN: fetch jobs currently offered to this worker
  // (booking_offers row, status='pending') that they haven't responded to
  // yet. Joined to the underlying booking for display (service, address,
  // price) and to the customer's name, same shape as fetchBookings above.
  const fetchOfferedJobs = useCallback(async () => {
    if (!profile?.id) return;
    const {
      data,
      error
    } = await supabase.from('booking_offers').select('id, booking_id, offered_at, booking:booking_id(*, customer:customer_id(name))').eq('worker_id', profile.id).eq('status', 'pending').order('offered_at', {
      ascending: false
    });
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
    const channel = supabase.channel('worker-offers-' + profile.id).on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'booking_offers',
      filter: `worker_id=eq.${profile.id}`
    }, () => {
      fetchOfferedJobs();
    }).subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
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
        const {
          data,
          error
        } = await supabase.rpc('accept_booking_offer', {
          p_booking_id: offer.booking_id
        });
        if (handleSupabaseError(error, 'Job accept karte waqt')) return;
        if (!data?.won) {
          Alert.alert('Job Taken', 'This job was already taken by another worker.');
        } else {
          fetchBookings();
          navigation.navigate('WorkerActiveJob', {
            bookingId: offer.booking_id
          });
        }
      } else {
        const {
          error
        } = await supabase.rpc('reject_booking_offer', {
          p_booking_id: offer.booking_id
        });
        handleSupabaseError(error, 'Job reject karte waqt');
      }
    } finally {
      if (isMountedRef.current) setRespondingOfferId(null);
      fetchOfferedJobs();
    }
  };
  useEffect(() => {
    fetchServices().then(setServices);
    fetchBookings();
  }, [fetchBookings]);

  // Realtime subscription
  useEffect(() => {
    if (!profile?.id) return;
    const channel = supabase.channel('worker-bookings-' + profile.id).on('postgres_changes', {
      event: 'INSERT',
      schema: 'public',
      table: 'bookings',
      filter: `worker_id=eq.${profile.id}`
    }, payload => {
      const newBooking = payload.new;
      if (!prevBookingIds.current.has(newBooking.id)) {
        prevBookingIds.current.add(newBooking.id);
        supabase.from('bookings').select('*, customer:customer_id(name)').eq('id', newBooking.id).single().then(({
          data,
          error
        }) => {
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
    }).on('postgres_changes', {
      event: 'UPDATE',
      schema: 'public',
      table: 'bookings',
      filter: `worker_id=eq.${profile.id}`
    }, payload => {
      const updated = payload.new;
      if (updated.status === 'completed' || updated.status === 'cancelled') {
        setBookings(prev => prev.filter(b => b.id !== updated.id));
      } else {
        setBookings(prev => prev.map(b => b.id === updated.id ? {
          ...b,
          ...updated
        } : b));
      }
    }).subscribe((status, err) => {
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        logSupabaseError(err || {
          message: `Realtime channel status: ${status}`
        }, 'Worker bookings realtime subscription');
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
      const {
        status
      } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        // Permission denied — log quietly, don't block toggle
        logSupabaseError({
          message: 'Location permission denied — skipping location update'
        }, 'Worker availability toggle: location');
        return;
      }
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced
      });
      const {
        latitude,
        longitude
      } = position.coords;
      const {
        error: locError
      } = await supabase.from('profiles').update({
        last_lat: latitude,
        last_lng: longitude,
        location_updated_at: new Date().toISOString()
      }).eq('id', profile.id);
      if (locError) {
        logSupabaseError(locError, 'Worker availability toggle: saving location to profiles');
      }
    } catch (err) {
      // GPS unavailable, timeout, or any other error — log silently
      logSupabaseError({
        message: err?.message || 'Unknown GPS error'
      }, 'Worker availability toggle: GPS fetch failed');
    }
  };
  // ─────────────────────────────────────────────────────────────────────────

  const toggleAvailability = async val => {
    const previousState = available;
    setAvailable(val); // optimistic update — UI responds instantly
    const {
      error
    } = await supabase.from('profiles').update({
      is_available: val
    }).eq('id', profile.id);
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
  const hasActiveJob = bookings.some(b => WORKER_TRACKING_STATUSES.includes(b.status));

  // "Auto map screen open ho jaye" — if the worker already has an active
  // job (app was reopened mid-job, or they navigated back to Home
  // manually), drop them back into WorkerActiveJobScreen automatically
  // instead of just showing it as a list row. Only once per mount (via the
  // ref) so tapping "back" from that screen doesn't immediately bounce them
  // right back into it in a loop.
  const autoOpenedRef = useRef(false);
  useEffect(() => {
    if (loading || autoOpenedRef.current || !hasActiveJob) return;
    const activeBooking = bookings.find(b => WORKER_TRACKING_STATUSES.includes(b.status));
    if (!activeBooking) return;
    autoOpenedRef.current = true;
    navigation.navigate('WorkerActiveJob', {
      bookingId: activeBooking.id
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, hasActiveJob]);
  return <View style={styles.container}>
      <OfflineBanner />

      {/* Isolated GPS tracker - only re-renders itself on location ticks */}
      <ActiveJobLocationTracker profile={profile} hasActiveJob={hasActiveJob} />

      {/* Dimmed + untappable while the city gate is up (stage 'city') —
          pointerEvents="none" blocks every touch inside, and the opacity
          drop gives the "rest of the screen is out of reach" read without
          a native blur dependency. Normal/interactive otherwise. */}
      <View style={onboardingStage === 'city' ? styles.dimmedContent : styles.fullFlex} pointerEvents={onboardingStage === 'city' ? 'none' : 'auto'}>
      <WorkerHeader name={profile?.name} photoUrl={profile?.profile_photo_url} serviceIconName={getServiceMeta(services, profile?.service_type).iconName} serviceType={profile?.service_type} onLogout={signOut} />

      <AvailabilityCard available={available} onToggle={toggleAvailability} />

      {/* Deferred to the final onboarding stage — shows together with the
          rest of the normal dashboard, not competing with the city gate
          or the phone reminder for attention. */}
      {onboardingStage === 'done' && <VerificationStatusBanner status={profile?.verification_status} isVerified={profile?.is_verified} onReapply={() => navigation.navigate('Verification')} />}

      {/* Non-blocking slide-up nudge — floating card, not a modal. Tapping
          anywhere else on screen (job list, availability toggle, header)
          keeps working normally while this is showing. */}
      <PhoneReminderSheet visible={phoneReminderVisible} onPress={() => navigation.navigate('Profile', {
        openPhoneEdit: true
      })} onDismiss={dismissPhoneReminder} />

      {/* UNIFIED HOME LIST (bug fix): "Naye Offers" and "Meri Jobs" used to
          be two visually separate, independently-scrolling regions — the
          offers block above sat in a plain (non-scrolling) View while only
          the bookings list below it scrolled, so the screen visibly split
          into two disconnected sections the moment an offer came in. Both
          are now rendered inside ONE FlatList (offers + section headers
          live in ListHeaderComponent, bookings are the list's `data`) so
          the whole dashboard scrolls together as a single screen. */}
      <FlatList style={styles.fullFlex} data={bookings} keyExtractor={item => item.id} contentContainerStyle={styles.listContent} removeClippedSubviews initialNumToRender={10} maxToRenderPerBatch={10} windowSize={5} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.brand.default} colors={[colors.brand.default]} />} ListHeaderComponent={<>
            {/* WORKER MATCHING REDESIGN: jobs offered to this worker
                (batch/race model). Not gated behind offeredLoading with a
                spinner (a job offer appearing/disappearing quickly is
                normal here, unlike the main list) — just renders nothing
                when there's nothing pending. */}
            {offeredJobs.length > 0 && <View style={styles.section}>
                <View style={{
            flexDirection: 'row',
            alignItems: 'center'
          }}>
                  <Icon name="bell" size="sm" color="default" />
                  <Text variant="h3" style={{
              marginLeft: spacing.xs
            }}>Naye Offers</Text>
                </View>
                <View style={styles.countBadge}>
                  <Text style={{
              color: colors.text.inverse,
              fontSize: 12,
              fontWeight: '700'
            }}>{offeredJobs.length}</Text>
                </View>
              </View>}
            {offeredJobs.length > 0 && <View style={styles.offersWrap}>
                {offeredJobs.map(offer => <OfferedJobCard key={offer.id} offer={offer} responding={respondingOfferId === offer.id} onAccept={o => respondToOffer(o, true)} onReject={o => respondToOffer(o, false)} highlighted={!!highlightedOfferBookingId && offer.booking_id === highlightedOfferBookingId} />)}
              </View>}

            <View style={styles.section}>
              <Text variant="h3">Meri Jobs</Text>
              <View style={styles.countBadge}>
                <Text style={{
              color: colors.text.inverse,
              fontSize: 12,
              fontWeight: '700'
            }}>{bookings.length}</Text>
              </View>
            </View>

            {loading ? <View style={styles.listPadding}>
                <Skeleton variant="bookingCard" count={3} />
              </View> : error ? <View style={styles.listPadding}>
                <ErrorState fullScreen={false} message={error} onRetry={() => {
            setError(null);
            fetchBookings();
          }} />
              </View> : null}
          </>} ListEmptyComponent={!loading && !error ? <View style={styles.listPadding}>
              <EmptyState fullScreen={false} icon="inbox" title="No jobs right now" desc="Stay online — offers will come" />
            </View> : null} renderItem={({
        item
      }) => {
        return <View style={styles.listPadding}>
              <WorkerJobCard item={item} unreadCount={unreadCounts[item.id]} onPress={() => navigation.navigate('WorkerActiveJob', {
            bookingId: item.id
          })} />
            </View>;
      }} />

      <DeclineReasonModal visible={!!declineBooking} onClose={() => setDeclineBooking(null)} booking={declineBooking || {}} onDeclined={fetchBookings} />
      </View>

      {/* Blocking stage — full-screen overlay, sits above the dimmed
          content above. Disappears the moment profile.city is saved and
          never reappears after that. */}
      {onboardingStage === 'city' && cityOptions.length > 0 && <CityGateOverlay>
          <WorkerCityPrompt cities={cityOptions} onSelect={handleSelectCity} saving={savingCity} />
        </CityGateOverlay>}
    </View>;
}
export default track(WorkerHomeScreen, 'WorkerHomeScreen');
const createStyles = colors => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface.background
  },
  fullFlex: {
    flex: 1
  },
  dimmedContent: {
    flex: 1,
    opacity: 0.35
  },
  section: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.lg,
    marginBottom: spacing.xs
  },
  countBadge: {
    backgroundColor: colors.brand.default,
    borderRadius: 10,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2
  },
  // BUG FIX: single-FlatList home screen — see the ListHeaderComponent
  // above. listContent/listPadding replace the old FlatList-only
  // `padding: spacing.lg` (that padding would previously have also
  // squeezed the full-bleed WorkerHeader if applied at the content-
  // container level, so it's applied per-row instead).
  listContent: {
    paddingBottom: spacing.xl
  },
  listPadding: {
    paddingHorizontal: spacing.lg
  },
  offersWrap: {
    paddingHorizontal: spacing.lg
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 60
  }
});