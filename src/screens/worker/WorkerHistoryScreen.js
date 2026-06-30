import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, FlatList,
  ActivityIndicator, RefreshControl, TouchableOpacity
} from 'react-native';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { handleSupabaseError } from '../../utils/errors';
import { DEFAULT_PAGE_SIZE, getRangeForPage } from '../../utils/pagination';
import { dedupeById } from '../../utils/api';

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
  const diff = (day === 0) ? 6 : day - 1;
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

const TABS = [
  { key: 'week',  label: 'Is Hafte',  getStart: getStartOfWeek },
  { key: 'month', label: 'Is Mahine', getStart: getStartOfMonth },
  { key: 'all',   label: 'Sab',       getStart: () => null },
];

export default function WorkerHistoryScreen() {
  const { profile } = useAuth();
  const [activeTab, setActiveTab] = useState('week');
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const pageRef = useRef(1);

  // Per-tab stats computed from a small aggregate query (NOT from paginated jobs,
  // which would give wrong totals if the worker has more than one page).
  const [stats, setStats] = useState({ completedCount: 0, cancelledCount: 0, totalEarnings: 0, totalCommission: 0 });

  // ── FEATURE 1: Three earnings cards (Aaj / Is Hafte / Is Mahine) ─────────
  // Each is fetched via a SEPARATE Supabase query, all three run in parallel
  // via Promise.all() so there's no sequential latency penalty.
  const [earningsLoading, setEarningsLoading] = useState(true);
  const [earnings, setEarnings] = useState({ today: 0, week: 0, month: 0 });

  const fetchEarningsBreakdown = useCallback(async () => {
    if (!profile?.id) return;
    setEarningsLoading(true);

    const now = new Date().toISOString(); // upper bound = right now
    const todayStart   = getStartOfToday();
    const weekStart    = getStartOfLast7Days();
    const monthStart   = getStartOfMonth();

    // All three queries fired simultaneously
    const [todayRes, weekRes, monthRes] = await Promise.all([
      supabase
        .from('bookings')
        .select('worker_earning')
        .eq('worker_id', profile.id)
        .eq('status', 'completed')
        .gte('created_at', todayStart)
        .lte('created_at', now),
      supabase
        .from('bookings')
        .select('worker_earning')
        .eq('worker_id', profile.id)
        .eq('status', 'completed')
        .gte('created_at', weekStart)
        .lte('created_at', now),
      supabase
        .from('bookings')
        .select('worker_earning')
        .eq('worker_id', profile.id)
        .eq('status', 'completed')
        .gte('created_at', monthStart)
        .lte('created_at', now),
    ]);

    // Log errors silently — don't break the screen if one query fails
    if (todayRes.error) handleSupabaseError(todayRes.error, 'Aaj ki kamai load karte waqt');
    if (weekRes.error)  handleSupabaseError(weekRes.error,  'Hafte ki kamai load karte waqt');
    if (monthRes.error) handleSupabaseError(monthRes.error, 'Mahine ki kamai load karte waqt');

    const sumEarnings = (rows) =>
      (rows || []).reduce((s, r) => s + (r.worker_earning || 0), 0);

    setEarnings({
      today: sumEarnings(todayRes.data),
      week:  sumEarnings(weekRes.data),
      month: sumEarnings(monthRes.data),
    });
    setEarningsLoading(false);
  }, [profile?.id]);
  // ─────────────────────────────────────────────────────────────────────────

  // ── Stats query ──────────────────────────────────────
  const fetchStats = useCallback(async () => {
    if (!profile?.id) return;
    const tab = TABS.find(t => t.key === activeTab);
    const startDate = tab?.getStart?.();

    let query = supabase
      .from('bookings')
      .select('status, worker_earning, commission_amount')
      .eq('worker_id', profile.id)
      .in('status', ['completed', 'cancelled']);

    if (startDate) query = query.gte('created_at', startDate);

    const { data, error } = await query;
    if (handleSupabaseError(error, 'History stats load karte waqt')) return;

    const rows = data || [];
    const completedRows = rows.filter(j => j.status === 'completed');
    const cancelledCount = rows.length - completedRows.length;
    const totalEarnings = completedRows.reduce((s, j) => s + (j.worker_earning || 0), 0);
    const totalCommission = completedRows.reduce((s, j) => s + (j.commission_amount || 0), 0);
    setStats({ completedCount: completedRows.length, cancelledCount, totalEarnings, totalCommission });
  }, [profile?.id, activeTab]);

  // ── Jobs paginated query ─────────────────────────────
  const buildQuery = useCallback(() => {
    const tab = TABS.find(t => t.key === activeTab);
    const startDate = tab?.getStart?.();
    let q = supabase
      .from('bookings')
      .select('*, customer:customer_id(name, phone)', { count: 'exact' })
      .eq('worker_id', profile.id)
      .in('status', ['completed', 'cancelled'])
      .order('created_at', { ascending: false });
    if (startDate) q = q.gte('created_at', startDate);
    return q;
  }, [profile?.id, activeTab]);

  const fetchJobs = useCallback(async () => {
    if (!profile?.id) return;
    pageRef.current = 1;
    const { from, to } = getRangeForPage(1, PAGE_SIZE);
    const { data, error, count } = await buildQuery().range(from, to);
    setLoading(false);
    setRefreshing(false);
    if (handleSupabaseError(error, 'History load karte waqt')) return;
    setJobs(data || []);
    setHasMore((count || 0) > (data || []).length);
  }, [buildQuery, profile?.id]);

  const fetchMoreJobs = useCallback(async () => {
    if (!profile?.id || loadingMore || !hasMore) return;
    setLoadingMore(true);
    const nextPage = pageRef.current + 1;
    const { from, to } = getRangeForPage(nextPage, PAGE_SIZE);
    const { data, error, count } = await buildQuery().range(from, to);
    setLoadingMore(false);
    if (handleSupabaseError(error, 'Aur history load karte waqt')) return;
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
    // Earnings cards are global (not tab-filtered), refetch on mount only
    // but also triggered by refresh (see handleRefresh below)
  }, [activeTab]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch earnings on mount once profile is ready
  useEffect(() => {
    if (profile?.id) fetchEarningsBreakdown();
  }, [profile?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleRefresh = () => {
    setRefreshing(true);
    fetchJobs();
    fetchStats();
    fetchEarningsBreakdown(); // FEATURE 1: also refresh earnings cards
  };

  if (loading) {
    return <ActivityIndicator color="#F5A623" size="large" style={{ flex: 1, backgroundColor: '#F7F6F2' }} />;
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Kaam History</Text>
      </View>

      {/* ── Tab bar ─────────────────────────── */}
      <View style={styles.tabBar}>
        {TABS.map(t => (
          <TouchableOpacity
            key={t.key}
            style={styles.tabItem}
            onPress={() => setActiveTab(t.key)}>
            <Text style={[styles.tabLabel, activeTab === t.key && styles.tabLabelActive]}>
              {t.label}
            </Text>
            {activeTab === t.key && <View style={styles.tabUnderline} />}
          </TouchableOpacity>
        ))}
      </View>

      {/* ── FEATURE 1: Earnings Breakdown Cards ─────────────────────────── */}
      <View style={styles.earningsSection}>
        <Text style={styles.earningsSectionTitle}>💰 Aapki Kamai</Text>
        {earningsLoading ? (
          <View style={styles.earningsRow}>
            {[0, 1, 2].map(i => (
              <View key={i} style={styles.earningsCard}>
                <ActivityIndicator color="#F5A623" size="small" />
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.earningsRow}>
            <View style={styles.earningsCard}>
              <Text style={styles.earningsCardLabel}>Aaj</Text>
              <Text style={styles.earningsCardAmount}>
                Rs. {earnings.today.toLocaleString()}
              </Text>
            </View>
            <View style={[styles.earningsCard, styles.earningsCardHighlight]}>
              <Text style={[styles.earningsCardLabel, { color: '#fff' }]}>Is Hafte</Text>
              <Text style={[styles.earningsCardAmount, { color: '#fff' }]}>
                Rs. {earnings.week.toLocaleString()}
              </Text>
            </View>
            <View style={styles.earningsCard}>
              <Text style={styles.earningsCardLabel}>Is Mahine</Text>
              <Text style={styles.earningsCardAmount}>
                Rs. {earnings.month.toLocaleString()}
              </Text>
            </View>
          </View>
        )}
      </View>
      {/* ────────────────────────────────────────────────────────────────── */}

      {/* ── Stats row ───────────────────────── */}
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={[styles.statNum, { color: '#22C55E' }]}>{stats.completedCount}</Text>
          <Text style={styles.statLabel}>Jobs Done</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statNum, { color: '#EF4444' }]}>{stats.cancelledCount}</Text>
          <Text style={styles.statLabel}>Cancel</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statNum, { color: '#22C55E', fontSize: 14 }]}>
            Rs. {stats.totalEarnings.toLocaleString()}
          </Text>
          <Text style={styles.statLabel}>Aapki Kamai</Text>
        </View>
        {/* Platform share — muted so it's clearly informational */}
        <View style={[styles.statCard, styles.statCardMuted]}>
          <Text style={[styles.statNum, { color: '#A09DB0', fontSize: 14 }]}>
            Rs. {stats.totalCommission.toLocaleString()}
          </Text>
          <Text style={[styles.statLabel, { color: '#C0BED0' }]}>Platform Ka Hissa</Text>
        </View>
      </View>

      {/* ── Job list ────────────────────────── */}
      {jobs.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>📋</Text>
          <Text style={styles.emptyTitle}>Is waqt koi history nahi</Text>
        </View>
      ) : (
        <FlatList
          data={jobs}
          keyExtractor={item => item.id}
          contentContainerStyle={{ padding: 16 }}
          removeClippedSubviews
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={5}
          onEndReached={fetchMoreJobs}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator color="#F5A623" style={{ marginVertical: 16 }} />
            ) : null
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor="#F5A623"
            />
          }
          renderItem={({ item }) => {
            const commissionPct = item.price > 0
              ? Math.round(((item.commission_amount || 0) / item.price) * 100)
              : 0;
            return (
              <View style={styles.card}>
                <View style={styles.cardRow}>
                  <View style={styles.custAvatar}>
                    <Text style={styles.custAvatarText}>
                      {item.customer?.name?.[0]?.toUpperCase()}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.custName}>{item.customer?.name}</Text>
                    {item.sub_service_name ? (
                      <Text style={styles.serviceName}>🔧 {item.sub_service_name}</Text>
                    ) : null}
                    <Text style={styles.address}>📍 {item.address}</Text>
                    {item.status === 'completed' && item.worker_earning > 0 && (
                      <>
                        <Text style={styles.earning}>
                          💰 Rs. {item.worker_earning} mila
                        </Text>
                        {item.commission_amount > 0 && (
                          <Text style={styles.commission}>
                            Platform: Rs. {item.commission_amount} ({commissionPct}%)
                          </Text>
                        )}
                      </>
                    )}
                    <Text style={styles.date}>
                      {new Date(item.created_at).toLocaleDateString('en-PK', {
                        day: 'numeric', month: 'short', year: 'numeric',
                      })}
                    </Text>
                  </View>
                  <View style={[
                    styles.badge,
                    { backgroundColor: item.status === 'completed' ? '#DCFCE7' : '#FEE2E2' },
                  ]}>
                    <Text style={[
                      styles.badgeText,
                      { color: item.status === 'completed' ? '#22C55E' : '#EF4444' },
                    ]}>
                      {item.status === 'completed' ? '✔ Done' : '✗ Cancel'}
                    </Text>
                  </View>
                </View>
                {item.rating > 0 && (
                  <View style={styles.ratingRow}>
                    <Text style={styles.ratingText}>
                      Customer rating: {'★'.repeat(item.rating)}{'☆'.repeat(5 - item.rating)}
                    </Text>
                  </View>
                )}
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F6F2' },
  header: {
    paddingHorizontal: 20, paddingTop: 55, paddingBottom: 10, backgroundColor: '#1C1C2E',
  },
  title: { fontSize: 22, fontWeight: '800', color: '#fff' },

  // Tab bar
  tabBar: {
    flexDirection: 'row', backgroundColor: '#1C1C2E',
    paddingHorizontal: 16, paddingBottom: 0,
  },
  tabItem: { flex: 1, alignItems: 'center', paddingVertical: 12 },
  tabLabel: { fontSize: 13, fontWeight: '600', color: 'rgba(255,255,255,0.4)' },
  tabLabelActive: { color: '#F5A623', fontWeight: '800' },
  tabUnderline: {
    position: 'absolute', bottom: 0, left: 8, right: 8, height: 2,
    backgroundColor: '#F5A623', borderRadius: 2,
  },

  // ── FEATURE 1: Earnings breakdown styles ──────────────────────────────
  earningsSection: {
    backgroundColor: '#1C1C2E',
    paddingHorizontal: 12, paddingBottom: 16,
    borderBottomLeftRadius: 24, borderBottomRightRadius: 24,
  },
  earningsSectionTitle: {
    fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.4)',
    marginBottom: 8, marginLeft: 2, letterSpacing: 0.5,
  },
  earningsRow: { flexDirection: 'row', gap: 8 },
  earningsCard: {
    flex: 1, backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14, padding: 12, alignItems: 'center',
    minHeight: 58, justifyContent: 'center',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)',
  },
  earningsCardHighlight: {
    backgroundColor: '#F5A623',
    borderColor: '#F5A623',
  },
  earningsCardLabel: {
    fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.5)',
    marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.4,
  },
  earningsCardAmount: {
    fontSize: 13, fontWeight: '800', color: '#fff',
  },
  // ─────────────────────────────────────────────────────────────────────

  // Stats
  statsRow: { flexDirection: 'row', gap: 8, padding: 12 },
  statCard: {
    flex: 1, backgroundColor: '#fff', borderRadius: 12, padding: 10, alignItems: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 6, elevation: 2,
  },
  statCardMuted: { backgroundColor: '#F7F6F2' },
  statNum: { fontSize: 16, fontWeight: '800', color: '#F5A623', marginBottom: 2 },
  statLabel: { fontSize: 9, color: '#A09DB0', fontWeight: '600', textAlign: 'center' },

  // Cards
  card: {
    backgroundColor: '#fff', borderRadius: 16, padding: 14, marginBottom: 10,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 6, elevation: 2,
  },
  cardRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  custAvatar: {
    width: 42, height: 42, borderRadius: 21, backgroundColor: '#1C1C2E',
    alignItems: 'center', justifyContent: 'center',
  },
  custAvatarText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  custName: { fontSize: 14, fontWeight: '700', color: '#1C1C2E', marginBottom: 2 },
  serviceName: { fontSize: 12, color: '#6B6980', marginBottom: 2 },
  address: { fontSize: 11, color: '#6B6980', marginBottom: 2 },
  earning: { fontSize: 12, color: '#22C55E', fontWeight: '700', marginBottom: 1 },
  commission: { fontSize: 11, color: '#A09DB0', marginBottom: 2 },
  date: { fontSize: 11, color: '#A09DB0' },
  badge: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, alignSelf: 'flex-start' },
  badgeText: { fontSize: 11, fontWeight: '700' },
  ratingRow: { marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#F0EEE8' },
  ratingText: { fontSize: 12, color: '#F5A623', fontWeight: '600' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: '#1C1C2E' },
});
