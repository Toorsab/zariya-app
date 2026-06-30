import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, ActivityIndicator,
  RefreshControl, TouchableOpacity, Modal, Linking,
  LayoutAnimation, Platform, UIManager
} from 'react-native';
import OfflineBanner from '../../components/OfflineBanner';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { fetchPlatformSettings } from '../../lib/settings';
import DisputeModal from '../../components/DisputeModal';
import CancelBookingModal from '../../components/CancelBookingModal';
import { handleSupabaseError, logSupabaseError } from '../../utils/errors';
import { DEFAULT_PAGE_SIZE, getRangeForPage } from '../../utils/pagination';
import { dedupeById } from '../../utils/api';
import { fetchServices, getServiceMeta } from '../../lib/services';

// Enable LayoutAnimation on Android (no-op on iOS, already enabled)
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const STATUS_CONFIG = {
  pending:     { label: 'Request Bheji Gayi',    color: '#F5A623', bg: '#FEF3DC', icon: '⏳' },
  accepted:    { label: 'Accept Ho Gayi',         color: '#3B82F6', bg: '#DBEAFE', icon: '✅' },
  on_the_way:  { label: 'Worker Aa Raha Hai',     color: '#F97316', bg: '#FEF9C3', icon: '🚗' },
  arrived:     { label: 'Worker Pahunch Gaya',    color: '#8B5CF6', bg: '#EDE9FE', icon: '📍' },
  in_progress: { label: 'Kaam Ho Raha Hai',       color: '#3B82F6', bg: '#DBEAFE', icon: '🔧' },
  completed:   { label: 'Mukammal',               color: '#22C55E', bg: '#DCFCE7', icon: '🎉' },
  cancelled:   { label: 'Cancel Ho Gaya',         color: '#EF4444', bg: '#FEE2E2', icon: '❌' },
};

const STATUS_STEPS = ['pending', 'accepted', 'on_the_way', 'arrived', 'in_progress', 'completed'];
const PAGE_SIZE = DEFAULT_PAGE_SIZE;

const REPORT_REASONS = [
  'Badtameezi ki',
  'Fraud ya dhoka',
  'Kaam theek nahi tha',
  'Fake profile',
  'Kuch aur',
];

export default function CustomerBookingsScreen({ navigation }) {
  const { profile } = useAuth();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [disputeBooking, setDisputeBooking] = useState(null);
  const [cancelBooking, setCancelBooking] = useState(null);
  const [reviewsEnabled, setReviewsEnabled] = useState(true);
  const [services, setServices] = useState([]);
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

  const toggleCard = (id) => {
    // Trigger smooth height animation before state update
    LayoutAnimation.easeInEaseOut();
    setExpandedId(prev => (prev === id ? null : id));
  };
  // ─────────────────────────────────────────────────────────────────────────

  // Fetches the FIRST page only — used on mount, pull-to-refresh, and
  // whenever realtime tells us something changed (safest way to stay in
  // sync without re-fetching the customer's entire booking history).
  const fetchBookings = useCallback(async () => {
    if (!profile?.id) return;
    pageRef.current = 1;
    const { from, to } = getRangeForPage(1, PAGE_SIZE);
    const { data, error, count } = await supabase
      .from('bookings')
      .select('*, worker:worker_id(name, phone)', { count: 'exact' })
      .eq('customer_id', profile.id)
      .order('created_at', { ascending: false })
      .range(from, to);
    setLoading(false);
    setRefreshing(false);
    if (handleSupabaseError(error, 'Bookings load karte waqt')) return;
    setBookings(data || []);
    setHasMore((count || 0) > (data || []).length);
  }, [profile?.id]);

  // Fetches the NEXT page and appends — used when the customer scrolls to
  // the bottom of the list (FlatList onEndReached).
  const fetchMoreBookings = useCallback(async () => {
    if (!profile?.id || loadingMore || !hasMore) return;
    setLoadingMore(true);
    const nextPage = pageRef.current + 1;
    const { from, to } = getRangeForPage(nextPage, PAGE_SIZE);
    const { data, error, count } = await supabase
      .from('bookings')
      .select('*, worker:worker_id(name, phone)', { count: 'exact' })
      .eq('customer_id', profile.id)
      .order('created_at', { ascending: false })
      .range(from, to);
    setLoadingMore(false);
    if (handleSupabaseError(error, 'Aur bookings load karte waqt')) return;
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

  useEffect(() => {
    fetchServices().then(setServices);
    fetchBookings();
    fetchPlatformSettings()
      .then(s => {
        setReviewsEnabled(s.feature_worker_reviews !== 'false');
      })
      .catch(e => logSupabaseError({ message: e?.message }, 'Platform settings load karte waqt'));
  }, [fetchBookings]);

  // Realtime subscription
  useEffect(() => {
    if (!profile?.id) return;

    const channel = supabase
      .channel('customer-bookings-' + profile.id)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'bookings',
          filter: `customer_id=eq.${profile.id}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            // Fetch full record with worker join
            fetchBookings();
          } else if (payload.eventType === 'UPDATE') {
            // BUG FIX: don't overwrite worker join data from payload.new
            // payload.new has no joined worker data — only update scalar fields
            setBookings(prev =>
              prev.map(b => {
                if (b.id !== payload.new.id) return b;
                // Merge only the booking fields, preserve existing worker join
                return {
                  ...b,
                  status: payload.new.status,
                  rating: payload.new.rating,
                  rating_comment: payload.new.rating_comment,
                  rated_at: payload.new.rated_at,
                  worker_earning: payload.new.worker_earning,
                  commission_amount: payload.new.commission_amount,
                };
              })
            );
          } else if (payload.eventType === 'DELETE') {
            setBookings(prev => prev.filter(b => b.id !== payload.old.id));
          }
        }
      )
      .subscribe((status, err) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          logSupabaseError(err || { message: `Realtime channel status: ${status}` }, 'Customer bookings realtime subscription');
        }
      });

    channelRef.current = channel;
    return () => {
      if (channelRef.current) supabase.removeChannel(channelRef.current);
    };
  }, [profile?.id]);

  // BUG FIX: only prompt rating ONCE per booking, not on every bookings state change
  useEffect(() => {
    if (!reviewsEnabled || bookings.length === 0) return;
    const unrated = bookings.find(
      b => b.status === 'completed' && !b.rating && !ratingPromptedRef.current.has(b.id)
    );
    if (unrated) {
      ratingPromptedRef.current.add(unrated.id);
      navigation.navigate('Rating', {
        booking: unrated,
        workerName: unrated.worker?.name || 'Worker',
        serviceType: unrated.service_type,
      });
    }
  }, [bookings, reviewsEnabled]);

  const openReportModal = (booking) => {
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
    const { error } = await supabase.from('disputes').insert({
      booking_id: reportBooking.id,
      raised_by: profile.id,
      raised_by_role: 'customer',
      reason: 'REPORT: ' + reportReason,
      status: 'open',
    });
    setReportSubmitting(false);
    if (handleSupabaseError(error, 'Worker report submit karte waqt')) return;
    reportedRef.current.add(reportBooking.id);
    forceReportRerender(n => n + 1);
    setReportSubmitted(true);
  };

  if (loading) {
    return (
      <ActivityIndicator
        color="#F5A623"
        size="large"
        style={{ flex: 1, backgroundColor: '#F7F6F2' }}
      />
    );
  }

  return (
    <View style={styles.container}>
      <OfflineBanner />
      <View style={styles.header}>
        <Text style={styles.title}>Meri Bookings</Text>
        <Text style={styles.count}>{bookings.length} total</Text>
      </View>

      {bookings.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>📋</Text>
          <Text style={styles.emptyTitle}>Koi booking nahi abhi</Text>
          <Text style={styles.emptyDesc}>Home se koi service book karein</Text>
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
          onEndReached={fetchMoreBookings}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator color="#F5A623" style={{ marginVertical: 16 }} />
            ) : null
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => { setRefreshing(true); fetchBookings(); }}
              tintColor="#F5A623"
              colors={['#F5A623']}
            />
          }
          ListHeaderComponent={() => {
            const hasProblem = bookings.some(b => b.status === 'cancelled' || b.status === 'disputed');
            if (!hasProblem) return null;
            return (
              <View style={styles.waBanner}>
                <Text style={styles.waBannerText}>Koi masla hua? 💬 WhatsApp pe baat karein</Text>
                <TouchableOpacity
                  style={styles.waBannerBtn}
                  onPress={() =>
                    Linking.openURL('https://wa.me/923706325098?text=Zariya+app+mein+madad+chahiye')
                  }>
                  <Text style={styles.waBannerBtnText}>Rabta Karein</Text>
                </TouchableOpacity>
              </View>
            );
          }}
          renderItem={({ item }) => {
            const st = STATUS_CONFIG[item.status] || STATUS_CONFIG.pending;
            const currentIdx = STATUS_STEPS.indexOf(item.status);
            const needsRating = item.status === 'completed' && !item.rating && reviewsEnabled;
            const isExpanded = expandedId === item.id;
            const svcMeta = getServiceMeta(services, item.service_type);

            return (
              <View style={styles.card}>
                {/* ── COLLAPSED HEADER — always visible, entire row is tappable ── */}
                <TouchableOpacity
                  style={styles.cardCollapsed}
                  onPress={() => toggleCard(item.id)}
                  activeOpacity={0.7}>

                  {/* Left: service icon + name */}
                  <View style={styles.collapsedLeft}>
                    <View style={[styles.svcIconWrap, { backgroundColor: svcMeta.color || '#FEF3DC' }]}>
                      <Text style={styles.svcIcon}>{svcMeta.icon}</Text>
                    </View>
                    <View style={styles.collapsedMeta}>
                      <Text style={styles.collapsedServiceName} numberOfLines={1}>
                        {item.service_type?.replace(/_/g, ' ').toUpperCase()}
                      </Text>
                      {/* Worker name on collapsed */}
                      {item.worker?.name ? (
                        <Text style={styles.collapsedWorkerName} numberOfLines={1}>
                          👷 {item.worker.name}
                        </Text>
                      ) : null}
                      {/* Date + price on collapsed */}
                      <View style={styles.collapsedSubRow}>
                        <Text style={styles.collapsedDate}>
                          {new Date(item.created_at).toLocaleDateString('en-PK', {
                            day: 'numeric', month: 'short', year: 'numeric',
                          })}
                        </Text>
                        {item.price > 0 && (
                          <Text style={styles.collapsedPrice}>Rs. {item.price}</Text>
                        )}
                      </View>
                    </View>
                  </View>

                  {/* Right: status badge + chevron */}
                  <View style={styles.collapsedRight}>
                    <View style={[styles.statusBadge, { backgroundColor: st.bg }]}>
                      <Text style={[styles.statusText, { color: st.color }]}>
                        {st.icon} {st.label}
                      </Text>
                    </View>
                    {/* Chevron rotates 180° when expanded */}
                    <Text style={[
                      styles.chevron,
                      isExpanded && styles.chevronExpanded,
                    ]}>
                      ▼
                    </Text>
                  </View>
                </TouchableOpacity>

                {/* ── EXPANDED BODY — only rendered when this card is open ── */}
                {isExpanded && (
                  <View style={styles.cardExpanded}>
                    <View style={styles.expandedDivider} />

                    {/* Service + price detail rows */}
                    {(item.sub_service_name || item.description) && (
                      <View style={styles.serviceDetailRow}>
                        <Text style={styles.serviceDetailLabel}>🔧 Kaam:</Text>
                        <Text style={styles.serviceDetailValue}>
                          {item.sub_service_name || item.description}
                        </Text>
                      </View>
                    )}
                    {item.price > 0 && (
                      <View style={styles.serviceDetailRow}>
                        <Text style={styles.serviceDetailLabel}>💰 Price:</Text>
                        <Text style={[styles.serviceDetailValue, styles.priceValue]}>
                          Rs. {item.price}
                        </Text>
                      </View>
                    )}

                    {/* Worker info with call button */}
                    {item.worker && (
                      <View style={styles.workerRow}>
                        <View style={styles.miniAvatar}>
                          <Text style={styles.miniAvatarText}>
                            {item.worker.name?.[0]?.toUpperCase()}
                          </Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.workerName}>{item.worker.name}</Text>
                          <Text style={styles.workerPhone}>{item.worker.phone}</Text>
                        </View>
                        {item.worker.phone ? (
                          <TouchableOpacity
                            style={styles.callBtn}
                            onPress={() => Linking.openURL(`tel:${item.worker.phone}`)}>
                            <Text style={styles.callBtnText}>📞 Call</Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>
                    )}

                    <Text style={styles.address}>📍 {item.address}</Text>

                    {/* Progress bar */}
                    <View style={styles.progressWrap}>
                      {STATUS_STEPS.map((s, i) => (
                        <View key={s} style={styles.progressStep}>
                          <View style={[
                            styles.progressDot,
                            i <= currentIdx && styles.progressDotActive,
                          ]} />
                          {i < STATUS_STEPS.length - 1 && (
                            <View style={[
                              styles.progressLine,
                              i < currentIdx && styles.progressLineActive,
                            ]} />
                          )}
                        </View>
                      ))}
                    </View>

                    {/* Cancel button — only while booking is pending/accepted */}
                    {(item.status === 'pending' || item.status === 'accepted') && (
                      <TouchableOpacity
                        style={styles.cancelBtn}
                        onPress={() => setCancelBooking(item)}>
                        <Text style={styles.cancelBtnText}>✕ Cancel Karein</Text>
                      </TouchableOpacity>
                    )}

                    {/* Rating button */}
                    {needsRating && (
                      <TouchableOpacity
                        style={styles.rateBtn}
                        onPress={() => {
                          ratingPromptedRef.current.add(item.id);
                          navigation.navigate('Rating', {
                            booking: item,
                            workerName: item.worker?.name || 'Worker',
                            serviceType: item.service_type,
                          });
                        }}>
                        <Text style={styles.rateBtnText}>⭐ Rating Dein</Text>
                      </TouchableOpacity>
                    )}

                    {/* Show existing rating */}
                    {item.rating > 0 && (
                      <View style={styles.ratedRow}>
                        <Text style={styles.ratedText}>
                          {'★'.repeat(item.rating)}{'☆'.repeat(5 - item.rating)}{' '}
                          Aapne {item.rating}/5 diya
                        </Text>
                      </View>
                    )}

                    {/* Dispute button */}
                    {item.status !== 'cancelled' && (
                      <TouchableOpacity
                        style={styles.disputeBtn}
                        onPress={() => setDisputeBooking(item)}>
                        <Text style={styles.disputeBtnText}>⚠️ Masla Hai? Dispute Raise Karein</Text>
                      </TouchableOpacity>
                    )}

                    {/* Report worker button — completed bookings only, once per booking */}
                    {item.status === 'completed' && !reportedRef.current.has(item.id) && (
                      <TouchableOpacity
                        style={styles.reportBtn}
                        onPress={() => openReportModal(item)}>
                        <Text style={styles.reportBtnText}>⚑ Report Karein</Text>
                      </TouchableOpacity>
                    )}
                  </View>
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
        userRole="customer"
      />

      <CancelBookingModal
        visible={!!cancelBooking}
        onClose={() => setCancelBooking(null)}
        booking={cancelBooking || {}}
        onCancelled={fetchBookings}
      />

      {/* Report Worker Modal */}
      <Modal visible={!!reportBooking} transparent animationType="slide" onRequestClose={closeReportModal}>
        <View style={styles.reportOverlay}>
          <View style={styles.reportCard}>
            {reportSubmitted ? (
              <View style={styles.reportSuccessWrap}>
                <Text style={styles.reportSuccessEmoji}>✅</Text>
                <Text style={styles.reportSuccessTitle}>Report submit ho gayi.</Text>
                <Text style={styles.reportSuccessDesc}>Admin review karega.</Text>
                <TouchableOpacity style={styles.reportCloseBtn} onPress={closeReportModal}>
                  <Text style={styles.reportCloseBtnText}>Theek Hai</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                <Text style={styles.reportTitle}>Worker Report Karein</Text>
                <Text style={styles.reportSubtitle}>Yeh report admin ko bheja jaega</Text>

                {REPORT_REASONS.map(r => (
                  <TouchableOpacity
                    key={r}
                    style={[styles.reportReasonCard, reportReason === r && styles.reportReasonCardActive]}
                    onPress={() => setReportReason(r)}>
                    <Text style={[styles.reportReasonText, reportReason === r && styles.reportReasonTextActive]}>{r}</Text>
                    {reportReason === r && <Text style={styles.reportCheckmark}>✓</Text>}
                  </TouchableOpacity>
                ))}

                <TouchableOpacity
                  style={[styles.reportSubmitBtn, !reportReason && styles.reportSubmitBtnDisabled]}
                  onPress={submitReport}
                  disabled={!reportReason || reportSubmitting}>
                  {reportSubmitting
                    ? <ActivityIndicator color="#fff" />
                    : <Text style={styles.reportSubmitBtnText}>Report Submit Karein</Text>
                  }
                </TouchableOpacity>
                <TouchableOpacity onPress={closeReportModal} style={{ alignItems: 'center', padding: 10 }}>
                  <Text style={styles.reportCancelText}>Cancel</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F6F2' },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 20, paddingTop: 55, paddingBottom: 16, backgroundColor: '#1C1C2E',
  },
  title: { fontSize: 22, fontWeight: '800', color: '#fff' },
  count: { fontSize: 13, color: 'rgba(255,255,255,0.4)', fontWeight: '600' },

  // ── FEATURE 2: Card accordion styles ─────────────────────────────────────
  card: {
    backgroundColor: '#fff', borderRadius: 18, marginBottom: 12,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 8, elevation: 2,
    overflow: 'hidden',
  },
  cardCollapsed: {
    flexDirection: 'row', alignItems: 'center',
    padding: 14, gap: 10,
  },
  collapsedLeft: {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10,
  },
  svcIconWrap: {
    width: 40, height: 40, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center',
  },
  svcIcon: { fontSize: 20 },
  collapsedMeta: { flex: 1 },
  collapsedServiceName: {
    fontSize: 13, fontWeight: '800', color: '#1C1C2E', marginBottom: 2,
  },
  collapsedWorkerName: {
    fontSize: 11, color: '#6B6980', marginBottom: 2,
  },
  collapsedSubRow: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
  },
  collapsedDate: { fontSize: 11, color: '#A09DB0' },
  collapsedPrice: {
    fontSize: 11, fontWeight: '700', color: '#F5A623',
  },
  collapsedRight: {
    alignItems: 'flex-end', gap: 6,
  },
  chevron: {
    fontSize: 10, color: '#A09DB0',
    // No transform when collapsed
  },
  chevronExpanded: {
    transform: [{ rotate: '180deg' }],
    color: '#F5A623',
  },
  // Expanded section below the collapsed header
  cardExpanded: {
    paddingHorizontal: 14, paddingBottom: 14,
  },
  expandedDivider: {
    height: 1, backgroundColor: '#EEECEA', marginBottom: 12,
  },
  // ─────────────────────────────────────────────────────────────────────────

  statusBadge: { borderRadius: 20, paddingHorizontal: 8, paddingVertical: 4 },
  statusText: { fontSize: 10, fontWeight: '700' },
  serviceDetailRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  serviceDetailLabel: { fontSize: 12, color: '#6B6980', minWidth: 70 },
  serviceDetailValue: { fontSize: 12, fontWeight: '700', color: '#1C1C2E', flex: 1 },
  priceValue: { color: '#F5A623', fontSize: 13 },
  workerRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    marginTop: 8, marginBottom: 8,
    backgroundColor: '#F7F6F2', borderRadius: 10, padding: 10,
  },
  miniAvatar: {
    width: 34, height: 34, borderRadius: 17,
    backgroundColor: '#F5A623', alignItems: 'center', justifyContent: 'center',
  },
  miniAvatarText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  workerName: { fontSize: 13, fontWeight: '700', color: '#1C1C2E' },
  workerPhone: { fontSize: 11, color: '#6B6980' },
  callBtn: {
    backgroundColor: '#DCFCE7', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6,
    borderWidth: 1, borderColor: '#86EFAC',
  },
  callBtnText: { fontSize: 11, fontWeight: '700', color: '#166534' },
  address: { fontSize: 12, color: '#6B6980', marginBottom: 10 },
  progressWrap: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  progressStep: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  progressDot: {
    width: 10, height: 10, borderRadius: 5,
    backgroundColor: '#EEECEA', borderWidth: 1, borderColor: '#D1D0D8',
  },
  progressDotActive: { backgroundColor: '#F5A623', borderColor: '#F5A623' },
  progressLine: { flex: 1, height: 2, backgroundColor: '#EEECEA' },
  progressLineActive: { backgroundColor: '#F5A623' },
  rateBtn: {
    backgroundColor: '#FEF3DC', borderRadius: 12, padding: 12,
    alignItems: 'center', marginBottom: 8,
    borderWidth: 1, borderColor: 'rgba(245,166,35,0.4)',
  },
  rateBtnText: { color: '#D4851A', fontWeight: '700', fontSize: 14 },
  ratedRow: { backgroundColor: '#FEF3DC', borderRadius: 10, padding: 10, marginBottom: 8 },
  ratedText: { color: '#D4851A', fontSize: 13, fontWeight: '600' },
  cancelBtn: {
    borderWidth: 1, borderColor: '#EF4444', backgroundColor: '#FEF2F2',
    borderRadius: 10, padding: 11, alignItems: 'center', marginBottom: 8,
  },
  cancelBtnText: { color: '#EF4444', fontSize: 13, fontWeight: '700' },
  disputeBtn: {
    borderWidth: 1, borderColor: '#FECACA', backgroundColor: '#FEF2F2',
    borderRadius: 10, padding: 10, alignItems: 'center', marginBottom: 8,
  },
  disputeBtnText: { color: '#EF4444', fontSize: 12, fontWeight: '600' },
  reportBtn: {
    borderWidth: 1, borderColor: '#D1D0D8', backgroundColor: '#F7F6F2',
    borderRadius: 10, padding: 10, alignItems: 'center', marginBottom: 8,
  },
  reportBtnText: { color: '#6B6980', fontSize: 12, fontWeight: '600' },
  date: { fontSize: 11, color: '#A09DB0' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: '#1C1C2E', marginBottom: 6 },
  emptyDesc: { fontSize: 13, color: '#A09DB0' },

  reportOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  reportCard: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 36 },
  reportTitle: { fontSize: 18, fontWeight: '800', color: '#1C1C2E', marginBottom: 4 },
  reportSubtitle: { fontSize: 12, color: '#6B6980', marginBottom: 18 },
  reportReasonCard: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#F7F6F2', borderRadius: 12, padding: 13, marginBottom: 8, borderWidth: 1.5, borderColor: '#EEECEA' },
  reportReasonCardActive: { borderColor: '#F5A623', backgroundColor: '#FEF3DC' },
  reportReasonText: { fontSize: 13, color: '#1C1C2E' },
  reportReasonTextActive: { color: '#D4851A', fontWeight: '700' },
  reportCheckmark: { color: '#D4851A', fontWeight: '800' },
  reportSubmitBtn: { backgroundColor: '#F5A623', borderRadius: 14, padding: 16, alignItems: 'center', marginTop: 14 },
  reportSubmitBtnDisabled: { opacity: 0.5 },
  reportSubmitBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  reportCancelText: { color: '#A09DB0', fontSize: 13 },
  reportSuccessWrap: { alignItems: 'center', paddingVertical: 16 },
  reportSuccessEmoji: { fontSize: 48, marginBottom: 12 },
  reportSuccessTitle: { fontSize: 18, fontWeight: '800', color: '#1C1C2E', marginBottom: 8, textAlign: 'center' },
  reportSuccessDesc: { fontSize: 13, color: '#6B6980', textAlign: 'center', lineHeight: 20, marginBottom: 20 },
  reportCloseBtn: { backgroundColor: '#F5A623', borderRadius: 12, paddingHorizontal: 28, paddingVertical: 12 },
  reportCloseBtnText: { color: '#fff', fontWeight: '700' },
  waBanner: {
    backgroundColor: '#DCFCE7', borderRadius: 14, padding: 14, marginBottom: 12,
    flexDirection: 'row', alignItems: 'center', gap: 10,
    borderWidth: 1, borderColor: '#86EFAC',
  },
  waBannerText: { flex: 1, fontSize: 12, color: '#166534', fontWeight: '600' },
  waBannerBtn: {
    backgroundColor: '#25D366', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7,
  },
  waBannerBtnText: { color: '#fff', fontSize: 11, fontWeight: '700' },
});
