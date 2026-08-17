import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { View, FlatList, ActivityIndicator, RefreshControl, LayoutAnimation, Platform, UIManager, StyleSheet } from 'react-native';
import { LoadingState, ErrorState, EmptyState } from '../../components/ui';
import OfflineBanner from '../../components/OfflineBanner';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context';
import { useSidebar } from '../../context/SidebarContext';
import { fetchPlatformSettings } from '../../lib/settings';
import DisputeModal from '../../components/DisputeModal';
import CancelBookingModal from '../../components/CancelBookingModal';
import { handleSupabaseError, logSupabaseError } from '../../utils/errors';
import { DEFAULT_PAGE_SIZE, getRangeForPage } from '../../utils/pagination';
import { dedupeById } from '../../utils/api';
import { fetchServices, getServiceMeta } from '../../lib/services';
import { isChatActive, getUnreadCounts } from '../../lib/chat';
import { useTheme } from "../../theme/ThemeContext";
import { useScreenTracking } from '../../hooks/useScreenTracking';
import BookingsHeader from '../../components/customer/BookingsHeader';
import BookingsWhatsAppBanner from '../../components/customer/BookingsWhatsAppBanner';
import BookingCard from '../../components/customer/BookingCard';
import ReportWorkerModal from '../../components/customer/ReportWorkerModal';
import { track } from '../../utils/profiling';

// Enable LayoutAnimation on Android (no-op on iOS, already enabled)
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}
const PAGE_SIZE = DEFAULT_PAGE_SIZE;
function CustomerBookingsScreen({
  navigation,
  route
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  const {
    profile
  } = useAuth();
  const {
    openSidebar
  } = useSidebar();
  // NOTIFICATION TAP FIX: a booking-update push notification tap resolves
  // to zariya://bookings?bookingId=... (see AuthProvider.tsx + the
  // `linking` config in App.js) — React Navigation attaches bookingId to
  // route.params automatically. Previously this screen ignored it
  // entirely, so tapping a notification always just opened the plain
  // bookings list (indistinguishable from opening the tab normally)
  // instead of the specific booking the notification was about. Used
  // below to auto-expand and scroll to that exact card once it's loaded.
  const highlightedBookingId = route?.params?.bookingId ?? null;
  const listRef = useRef(null);
  const hasScrolledToHighlightRef = useRef(false);
  const {
    reportLoaded
  } = useScreenTracking('Bookings', {
    role: 'customer'
  });
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [disputeBooking, setDisputeBooking] = useState(null);
  const [cancelBooking, setCancelBooking] = useState(null);
  const [reviewsEnabled, setReviewsEnabled] = useState(true);
  const [services, setServices] = useState([]);
  // BUG FIX (Sentry-reported crash): setWhatsappNumber was called below
  // (in the fetchPlatformSettings effect) without this state ever being
  // declared — a copy-paste gap from WorkerProfileScreen.js, which has the
  // same pattern correctly. Default matches the hardcoded fallback that
  // was in the WhatsApp banner button, now made dynamic via platform_settings.
  const [whatsappNumber, setWhatsappNumber] = useState('923706325098');
  const [unreadCounts, setUnreadCounts] = useState({}); // { [bookingId]: count }
  const channelRef = useRef(null);
  // BUG FIX: track which booking IDs we have already prompted rating for
  const ratingPromptedRef = useRef(new Set());
  // Tracks which booking IDs already have a worker report submitted,
  // same pattern as ratingPromptedRef — local-only, resets on app restart,
  // but prevents duplicate taps within a session.
  const reportedRef = useRef(new Set());
  const [, forceReportRerender] = useState(0);
  const [reportBooking, setReportBooking] = useState(null);
  const [reportReason, setReportReason] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportSubmitted, setReportSubmitted] = useState(false);
  // Tracks which page we're currently on, for "Load More" pagination
  const pageRef = useRef(1);

  // ── FEATURE 2: Accordion state ───────────────────────────────────────────
  // Only ONE card can be expanded at a time. null = all collapsed.
  const [expandedId, setExpandedId] = useState(null);
  const toggleCard = id => {
    // Trigger smooth height animation before state update
    LayoutAnimation.easeInEaseOut();
    setExpandedId(prev => prev === id ? null : id);
  };
  // ─────────────────────────────────────────────────────────────────────────

  // NOTIFICATION TAP FIX (continued): once the list has loaded and contains
  // the notified booking, auto-expand its card and scroll it into view.
  // Guarded by hasScrolledToHighlightRef so this only fires once per screen
  // visit — otherwise a later realtime refresh (fetchBookings re-running)
  // would keep yanking the list back to this card every time anything
  // about it changed.
  useEffect(() => {
    if (!highlightedBookingId || hasScrolledToHighlightRef.current || bookings.length === 0) return;
    const idx = bookings.findIndex(b => b.id === highlightedBookingId);
    if (idx === -1) return;
    hasScrolledToHighlightRef.current = true;
    setExpandedId(highlightedBookingId);
    // Small delay so the row layout (expanded height) settles before we
    // scroll, otherwise scrollToIndex can land slightly off target.
    setTimeout(() => {
      listRef.current?.scrollToIndex({
        index: idx,
        animated: true,
        viewPosition: 0.1
      });
    }, 150);
  }, [highlightedBookingId, bookings]);

  // Fetches the FIRST page only — used on mount, pull-to-refresh, and
  // whenever realtime tells us something changed (safest way to stay in
  // sync without re-fetching the customer's entire booking history).
  const fetchBookings = useCallback(async () => {
    if (!profile?.id) return;
    pageRef.current = 1;
    const {
      from,
      to
    } = getRangeForPage(1, PAGE_SIZE);
    const {
      data,
      error,
      count
    } = await supabase.from('bookings').select('*, worker:worker_id(name)', {
      count: 'exact'
    }).eq('customer_id', profile.id).order('created_at', {
      ascending: false
    }).range(from, to);
    setLoading(false);
    setRefreshing(false);
    // UX FIX: primary data fetch — inline retry instead of Alert.
    if (logSupabaseError(error, 'Bookings load karte waqt')) {
      setError('Could not load bookings. Please check your internet.');
      return;
    }
    setError(null);
    setBookings(data || []);
    setHasMore((count || 0) > (data || []).length);
  }, [profile?.id]);

  // Fetches the NEXT page and appends — used when the customer scrolls to
  // the bottom of the list (FlatList onEndReached).
  const fetchMoreBookings = useCallback(async () => {
    if (!profile?.id || loadingMore || !hasMore) return;
    setLoadingMore(true);
    const nextPage = pageRef.current + 1;
    const {
      from,
      to
    } = getRangeForPage(nextPage, PAGE_SIZE);
    const {
      data,
      error,
      count
    } = await supabase.from('bookings').select('*, worker:worker_id(name)', {
      count: 'exact'
    }).eq('customer_id', profile.id).order('created_at', {
      ascending: false
    }).range(from, to);
    setLoadingMore(false);
    // UX FIX: pagination failure — inline retry footer instead of Alert.
    if (logSupabaseError(error, 'Aur bookings load karte waqt')) {
      setLoadMoreError(true);
      return;
    }
    setLoadMoreError(false);
    if (data && data.length > 0) {
      pageRef.current = nextPage;
      setBookings(prev => {
        const merged = dedupeById([...prev, ...data]);
        setHasMore((count || 0) > merged.length);
        return merged;
      });
    } else {
      setHasMore(false);
    }
  }, [profile?.id, loadingMore, hasMore]);

  // Refresh unread chat badges whenever the booking list changes. Only active
  // bookings can have an open chat, so we only query those. Runs on load,
  // refresh, realtime updates, and screen focus (fetchBookings drives it).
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
  useEffect(() => {
    fetchServices().then(setServices);
    fetchBookings();
    fetchPlatformSettings().then(s => {
      setReviewsEnabled(s.feature_worker_reviews !== 'false');
      if (s.support_whatsapp) setWhatsappNumber(s.support_whatsapp);
    }).catch(e => logSupabaseError({
      message: e?.message
    }, 'Platform settings load karte waqt'));
  }, [fetchBookings]);

  // Refresh when tab comes into focus — fixes blank/stale history on tab switch
  useFocusEffect(useCallback(() => {
    fetchBookings();
  }, [fetchBookings]));

  // Realtime subscription
  useEffect(() => {
    if (!profile?.id) return;
    const channel = supabase.channel('customer-bookings-' + profile.id).on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'bookings',
      filter: `customer_id=eq.${profile.id}`
    }, payload => {
      if (payload.eventType === 'INSERT') {
        // Fetch full record with worker join
        fetchBookings();
      } else if (payload.eventType === 'UPDATE') {
        // BUG FIX: don't overwrite worker join data from payload.new
        // payload.new has no joined worker data — only update scalar fields
        setBookings(prev => prev.map(b => {
          if (b.id !== payload.new.id) return b;
          // Merge only the booking fields, preserve existing worker join
          return {
            ...b,
            status: payload.new.status,
            rating: payload.new.rating,
            rating_comment: payload.new.rating_comment,
            rated_at: payload.new.rated_at,
            worker_earning: payload.new.worker_earning,
            commission_amount: payload.new.commission_amount
          };
        }));
      } else if (payload.eventType === 'DELETE') {
        setBookings(prev => prev.filter(b => b.id !== payload.old.id));
      }
    }).subscribe((status, err) => {
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        logSupabaseError(err || {
          message: `Realtime channel status: ${status}`
        }, 'Customer bookings realtime subscription');
      }
    });
    channelRef.current = channel;
    return () => {
      if (channelRef.current) supabase.removeChannel(channelRef.current);
    };
  }, [profile?.id, fetchBookings]);

  // BUG FIX: only prompt rating ONCE per booking, not on every bookings state change
  useEffect(() => {
    if (!reviewsEnabled || bookings.length === 0) return;
    const unrated = bookings.find(b => b.status === 'completed' && !b.rating && !ratingPromptedRef.current.has(b.id));
    if (unrated) {
      ratingPromptedRef.current.add(unrated.id);
      navigation.navigate('Rating', {
        booking: unrated,
        workerName: unrated.worker?.name || 'Worker',
        serviceType: unrated.service_type
      });
    }
  }, [bookings, reviewsEnabled, navigation]);
  const openReportModal = booking => {
    setReportReason('');
    setReportSubmitted(false);
    setReportBooking(booking);
  };
  const closeReportModal = () => {
    setReportBooking(null);
    setReportReason('');
    setReportSubmitted(false);
  };
  const submitReport = async () => {
    if (!reportReason || !reportBooking) return;
    setReportSubmitting(true);
    const {
      error
    } = await supabase.from('disputes').insert({
      booking_id: reportBooking.id,
      raised_by: profile.id,
      raised_by_role: 'customer',
      reason: 'REPORT: ' + reportReason,
      status: 'open'
    });
    setReportSubmitting(false);
    if (handleSupabaseError(error, 'Worker report submit karte waqt')) return;
    reportedRef.current.add(reportBooking.id);
    forceReportRerender(n => n + 1);
    setReportSubmitted(true);
  };

  // PERFORMANCE: stable renderItem reference (was an inline arrow function
  // recreated every render). BookingCard itself is React.memo'd, so rows
  // whose own props haven't changed skip re-rendering. Same logic/fields as
  // before — nothing here changed, just given a name + useCallback wrapper.
  // NOTE: this must be defined here, BEFORE the `if (loading)` early return
  // below — hooks can't be called conditionally, and that early return
  // would otherwise skip this useCallback on the very renders where
  // loading is true, breaking the Rules of Hooks.
  const renderBookingItem = useCallback(({
    item
  }) => {
    const needsRating = item.status === 'completed' && !item.rating && reviewsEnabled;
    const isExpanded = expandedId === item.id;
    const svcMeta = getServiceMeta(services, item.service_type);
    return <BookingCard item={item} isExpanded={isExpanded} highlighted={item.id === highlightedBookingId} svcMeta={svcMeta} needsRating={needsRating} unreadCount={unreadCounts[item.id]} isReported={reportedRef.current.has(item.id)} onToggle={() => toggleCard(item.id)} onChatPress={() => navigation.navigate('Chat', {
      bookingId: item.id,
      otherName: item.worker?.name || 'Worker',
      otherId: item.worker_id,
      status: item.status,
      serviceType: item.service_type
    })} onCancelPress={() => setCancelBooking(item)} onRatePress={() => {
      ratingPromptedRef.current.add(item.id);
      navigation.navigate('Rating', {
        booking: item,
        workerName: item.worker?.name || 'Worker',
        serviceType: item.service_type
      });
    }} onDisputePress={() => setDisputeBooking(item)} onReportPress={() => openReportModal(item)} />;
  }, [expandedId, services, reviewsEnabled, unreadCounts, navigation, highlightedBookingId]);
  if (loading) {
    return <LoadingState message="Loading bookings..." />;
  }
  const hasProblem = bookings.some(b => b.status === 'cancelled' || b.status === 'disputed');
  return <View style={styles.container}>
      <OfflineBanner />
      <BookingsHeader name={profile?.name} count={bookings.length} onAvatarPress={openSidebar} />

      {error ? <ErrorState message={error} onRetry={() => {
      setError(null);
      fetchBookings();
    }} /> : bookings.length === 0 ? <EmptyState icon="clipboard" title="No bookings yet" desc="Book a service from Home to get started" /> : <FlatList ref={listRef} data={bookings} keyExtractor={item => item.id} contentContainerStyle={{
      padding: 16
    }} removeClippedSubviews initialNumToRender={10} maxToRenderPerBatch={10} windowSize={5} onEndReached={fetchMoreBookings} onEndReachedThreshold={0.4} onScrollToIndexFailed={info => {
      // Variable-height rows (accordion) mean scrollToIndex's estimate can
      // miss on the first attempt — retry once after layout settles rather
      // than silently failing to bring the notified booking into view.
      setTimeout(() => {
        listRef.current?.scrollToIndex({
          index: info.index,
          animated: true,
          viewPosition: 0.1
        });
      }, 200);
    }} ListFooterComponent={loadingMore ? <ActivityIndicator color={colors.brand.default} style={{
      marginVertical: 16
    }} /> : loadMoreError ? <ErrorState fullScreen={false} message="Could not load more bookings" onRetry={() => {
      setLoadMoreError(false);
      fetchMoreBookings();
    }} /> : null} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => {
      setRefreshing(true);
      fetchBookings();
    }} tintColor={colors.brand.default} colors={[colors.brand.default]} />} ListHeaderComponent={hasProblem ? <BookingsWhatsAppBanner whatsappNumber={whatsappNumber} /> : null} renderItem={renderBookingItem} />}

      <DisputeModal visible={!!disputeBooking} onClose={() => setDisputeBooking(null)} booking={disputeBooking || {}} userId={profile?.id} userRole="customer" />

      <CancelBookingModal visible={!!cancelBooking} onClose={() => setCancelBooking(null)} booking={cancelBooking || {}} onCancelled={fetchBookings} />

      <ReportWorkerModal visible={!!reportBooking} submitted={reportSubmitted} reason={reportReason} setReason={setReportReason} submitting={reportSubmitting} onSubmit={submitReport} onClose={closeReportModal} />
    </View>;
}
export default track(CustomerBookingsScreen, 'CustomerBookingsScreen');
const createStyles = colors => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface.background
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: 12
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.text.primary,
    marginBottom: 4
  },
  emptyDesc: {
    fontSize: 13,
    color: colors.text.secondary,
    textAlign: 'center'
  }
});