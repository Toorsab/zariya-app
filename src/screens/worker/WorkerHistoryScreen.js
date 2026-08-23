import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { View, FlatList, StyleSheet, ActivityIndicator, RefreshControl, TouchableOpacity } from 'react-native';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context';
import { logSupabaseError } from '../../utils/errors';
import { DEFAULT_PAGE_SIZE, getRangeForPage } from '../../utils/pagination';
import { dedupeById } from '../../utils/api';
import { Text, LoadingState, ErrorState, EmptyState } from '../../components/ui';
import OfflineBanner from '../../components/OfflineBanner';
import DisputeModal from '../../components/DisputeModal';
import { spacing, radii } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
import { useScreenTracking } from '../../hooks/useScreenTracking';
import EarningsCards from '../../components/worker/EarningsCards';
import HistoryJobCard from '../../components/worker/HistoryJobCard';
const PAGE_SIZE = DEFAULT_PAGE_SIZE;

// ── Date helpers ────────────────────────────────────────
function getStartOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}
function getStartOfLast7Days() {
  const d = new Date();
  d.setDate(d.getDate() - 7);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}
function getStartOfWeek() {
  const now = new Date();
  const day = now.getDay(); // 0=Sun … 6=Sat
  // ISO week starts Monday (1); adjust so Mon=0
  const diff = day === 0 ? 6 : day - 1;
  const monday = new Date(now);
  monday.setDate(now.getDate() - diff);
  monday.setHours(0, 0, 0, 0);
  return monday.toISOString();
}
function getStartOfMonth() {
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth(), 1);
  first.setHours(0, 0, 0, 0);
  return first.toISOString();
}
const TABS = [{
  key: 'week',
  label: 'Is Hafte',
  getStart: getStartOfWeek
}, {
  key: 'month',
  label: 'Is Mahine',
  getStart: getStartOfMonth
}, {
  key: 'all',
  label: 'Sab',
  getStart: () => null
}];
export default function WorkerHistoryScreen() {
  const {
    colors,
    elevation
  } = useTheme();
  const styles = createStyles(colors, elevation);
  const {
    profile
  } = useAuth();
  const {
    reportLoaded
  } = useScreenTracking('History', {
    role: 'worker'
  });
  const [activeTab, setActiveTab] = useState('week');
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const pageRef = useRef(1);
  // GAP FIX: worker-side dispute now reachable for completed jobs too (see
  // HistoryJobCard's onDispute) — same DisputeModal WorkerHomeScreen uses
  // for active jobs, just triggered from here instead.
  const [disputeBooking, setDisputeBooking] = useState(null);

  // Per-tab stats computed from a small aggregate query (NOT from paginated jobs,
  // which would give wrong totals if the worker has more than one page).
  const [stats, setStats] = useState({
    completedCount: 0,
    cancelledCount: 0,
    totalEarnings: 0,
    totalCommission: 0
  });

  // ── FEATURE 1: Three earnings cards (Aaj / Is Hafte / Is Mahine) ─────────
  // Each is fetched via a SEPARATE Supabase query, all three run in parallel
  // via Promise.all() so there's no sequential latency penalty.
  const [earningsLoading, setEarningsLoading] = useState(true);
  const [earnings, setEarnings] = useState({
    today: 0,
    week: 0,
    month: 0
  });
  const fetchEarningsBreakdown = useCallback(async () => {
    if (!profile?.id) return;
    setEarningsLoading(true);
    const now = new Date().toISOString(); // upper bound = right now
    const todayStart = getStartOfToday();
    const weekStart = getStartOfLast7Days();
    const monthStart = getStartOfMonth();

    // All three queries fired simultaneously
    const [todayRes, weekRes, monthRes] = await Promise.all([supabase.from('bookings').select('worker_earning').eq('worker_id', profile.id).eq('status', 'completed').gte('created_at', todayStart).lte('created_at', now), supabase.from('bookings').select('worker_earning').eq('worker_id', profile.id).eq('status', 'completed').gte('created_at', weekStart).lte('created_at', now), supabase.from('bookings').select('worker_earning').eq('worker_id', profile.id).eq('status', 'completed').gte('created_at', monthStart).lte('created_at', now)]);

    // UX FIX: this comment said "silently" but handleSupabaseError still
    // popped an Alert — now actually silent (logSupabaseError only logs).
    if (todayRes.error) logSupabaseError(todayRes.error, 'Aaj ki kamai load karte waqt');
    if (weekRes.error) logSupabaseError(weekRes.error, 'Hafte ki kamai load karte waqt');
    if (monthRes.error) logSupabaseError(monthRes.error, 'Mahine ki kamai load karte waqt');
    const sumEarnings = rows => (rows || []).reduce((s, r) => s + (r.worker_earning || 0), 0);
    setEarnings({
      today: sumEarnings(todayRes.data),
      week: sumEarnings(weekRes.data),
      month: sumEarnings(monthRes.data)
    });
    setEarningsLoading(false);
  }, [profile?.id]);
  // ─────────────────────────────────────────────────────────────────────────

  // ── Stats query ──────────────────────────────────────
  const fetchStats = useCallback(async () => {
    if (!profile?.id) return;
    const tab = TABS.find(t => t.key === activeTab);
    const startDate = tab?.getStart?.();
    let query = supabase.from('bookings').select('status, worker_earning, commission_amount').eq('worker_id', profile.id).in('status', ['completed', 'cancelled']);
    if (startDate) query = query.gte('created_at', startDate);
    const {
      data,
      error
    } = await query;
    if (logSupabaseError(error, 'History stats load karte waqt')) return;
    const rows = data || [];
    const completedRows = rows.filter(j => j.status === 'completed');
    const cancelledCount = rows.length - completedRows.length;
    const totalEarnings = completedRows.reduce((s, j) => s + (j.worker_earning || 0), 0);
    const totalCommission = completedRows.reduce((s, j) => s + (j.commission_amount || 0), 0);
    setStats({
      completedCount: completedRows.length,
      cancelledCount,
      totalEarnings,
      totalCommission
    });
  }, [profile?.id, activeTab]);

  // ── Jobs paginated query ─────────────────────────────
  const buildQuery = useCallback(() => {
    const tab = TABS.find(t => t.key === activeTab);
    const startDate = tab?.getStart?.();
    let q = supabase.from('bookings').select('*, customer:customer_id(name)', {
      count: 'exact'
    }).eq('worker_id', profile.id).in('status', ['completed', 'cancelled']).order('created_at', {
      ascending: false
    });
    if (startDate) q = q.gte('created_at', startDate);
    return q;
  }, [profile?.id, activeTab]);
  const fetchJobs = useCallback(async () => {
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
    } = await buildQuery().range(from, to);
    setLoading(false);
    setRefreshing(false);
    // UX FIX: primary data fetch — inline retry instead of Alert.
    if (logSupabaseError(error, 'History load karte waqt')) {
      setError('Could not load history. Please check your internet.');
      return;
    }
    setError(null);
    setJobs(data || []);
    setHasMore((count || 0) > (data || []).length);
  }, [buildQuery, profile?.id]);
  const fetchMoreJobs = useCallback(async () => {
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
    } = await buildQuery().range(from, to);
    setLoadingMore(false);
    if (logSupabaseError(error, 'Aur history load karte waqt')) return;
    if (data && data.length > 0) {
      pageRef.current = nextPage;
      setJobs(prev => {
        const merged = dedupeById([...prev, ...data]);
        setHasMore((count || 0) > merged.length);
        return merged;
      });
    } else {
      setHasMore(false);
    }
  }, [buildQuery, profile?.id, loadingMore, hasMore]);
  useEffect(() => {
    setLoading(true);
    setJobs([]);
    fetchJobs();
    fetchStats();
  }, [activeTab]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch earnings on mount once profile is ready
  useEffect(() => {
    if (profile?.id) fetchEarningsBreakdown();
  }, [profile?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Refresh when tab comes into focus — fixes blank/stale history on tab switch
  useFocusEffect(useCallback(() => {
    fetchJobs();
    fetchStats();
    fetchEarningsBreakdown();
  }, [activeTab]) // eslint-disable-line react-hooks/exhaustive-deps
  );
  const handleRefresh = () => {
    setRefreshing(true);
    fetchJobs();
    fetchStats();
    fetchEarningsBreakdown(); // FEATURE 1: also refresh earnings cards
  };

  // PERFORMANCE: stable renderItem reference (was inline arrow function
  // recreated every render); HistoryJobCard is React.memo'd. No logic change.
  const renderHistoryItem = useCallback(({
    item
  }) => <HistoryJobCard item={item} onDispute={setDisputeBooking} />, []);
  if (loading) {
    return <LoadingState message="Loading history..." />;
  }
  return <View style={styles.container}>
      <OfflineBanner />
      <View style={styles.header}>
        <Text variant="h2" style={{
        color: colors.text.primary
      }}>Job History</Text>
      </View>

      {/* ── Tab bar ─────────────────────────── */}
      <View style={styles.tabBar}>
        {TABS.map(t => <TouchableOpacity key={t.key} style={styles.tabItem} onPress={() => setActiveTab(t.key)}>
            <Text variant="label" style={{
          color: activeTab === t.key ? colors.brand.default : colors.text.muted
        }}>
              {t.label}
            </Text>
            {activeTab === t.key && <View style={styles.tabUnderline} />}
          </TouchableOpacity>)}
      </View>

      <EarningsCards loading={earningsLoading} earnings={earnings} />

      {/* ── Stats row ───────────────────────── */}
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={[styles.statNum, {
          color: colors.semantic.success
        }]}>{stats.completedCount}</Text>
          <Text variant="caption" color="muted" style={styles.statLabel}>Jobs Done</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statNum, {
          color: colors.semantic.danger
        }]}>{stats.cancelledCount}</Text>
          <Text variant="caption" color="muted" style={styles.statLabel}>Cancel</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statNum, {
          color: colors.semantic.success,
          fontSize: 14
        }]}>
            Rs. {stats.totalEarnings.toLocaleString()}
          </Text>
          <Text variant="caption" color="muted" style={styles.statLabel}>Your Earnings</Text>
        </View>
        {/* Platform share — muted so it's clearly informational */}
        <View style={[styles.statCard, styles.statCardMuted]}>
          <Text style={[styles.statNum, {
          color: colors.text.muted,
          fontSize: 14
        }]}>
            Rs. {stats.totalCommission.toLocaleString()}
          </Text>
          <Text variant="caption" color="muted" style={styles.statLabel}>Platform Ka Hissa</Text>
        </View>
      </View>

      {/* ── Job list ────────────────────────── */}
      {error ? <ErrorState message={error} onRetry={() => {
      setError(null);
      fetchJobs();
    }} /> : jobs.length === 0 ? <EmptyState icon="clipboard" title="No history right now" /> : <FlatList data={jobs} keyExtractor={item => item.id} contentContainerStyle={{
      padding: spacing.lg
    }} removeClippedSubviews initialNumToRender={10} maxToRenderPerBatch={10} windowSize={5} onEndReached={fetchMoreJobs} onEndReachedThreshold={0.4} ListFooterComponent={loadingMore ? <ActivityIndicator color={colors.brand.default} style={{
      marginVertical: spacing.lg
    }} /> : null} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.brand.default} colors={[colors.brand.default]} />} renderItem={renderHistoryItem} />}

      <DisputeModal visible={!!disputeBooking} onClose={() => setDisputeBooking(null)} booking={disputeBooking || {}} userId={profile?.id} userRole="worker" />
    </View>;
}
const createStyles = (colors, elevation) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface.background
  },
  loadingFill: {
    flex: 1,
    backgroundColor: colors.surface.background
  },
  // THEME FIX (#Issueii): header/tab bar were pinned to the always-dark
  // surface.dark token — now follow the active theme.
  header: {
    paddingHorizontal: spacing.xl,
    paddingTop: 55,
    paddingBottom: spacing.sm,
    backgroundColor: colors.surface.card
  },
  // Tab bar
  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.surface.card,
    paddingHorizontal: spacing.lg,
    paddingBottom: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.surface.border
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.md
  },
  tabUnderline: {
    position: 'absolute',
    bottom: 0,
    left: spacing.sm,
    right: spacing.sm,
    height: 2,
    backgroundColor: colors.brand.default,
    borderRadius: 2
  },
  // Stats
  statsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md
  },
  statCard: {
    flex: 1,
    backgroundColor: colors.surface.card,
    borderRadius: radii.md,
    padding: spacing.sm,
    alignItems: 'center',
    ...elevation.flat
  },
  statCardMuted: {
    backgroundColor: colors.surface.background
  },
  statNum: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.brand.default,
    marginBottom: 2
  },
  statLabel: {
    fontSize: 9,
    textAlign: 'center'
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: spacing.md
  }
});