import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, FlatList, TextInput,
  TouchableOpacity, ActivityIndicator, RefreshControl, Alert
} from 'react-native';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { handleSupabaseError, logSupabaseError } from '../../utils/errors';
import { DEFAULT_PAGE_SIZE, getRangeForPage } from '../../utils/pagination';
import { dedupeById } from '../../utils/api';
import { fetchServices, getServiceMeta } from '../../lib/services';

const PAGE_SIZE = DEFAULT_PAGE_SIZE;

// Static filter keys that always appear first in the chip bar
const STATIC_FILTERS = [
  { key: 'all',    label: 'Sab Workers' },
  { key: 'online', label: '🟢 Online' },
];

export default function WorkersDirectoryScreen({ route, navigation }) {
  const { serviceType, selectedSubServices } = route.params || {};
  const { profile } = useAuth();
  const [services, setServices] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [filtered, setFiltered] = useState([]);
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [jobCounts, setJobCounts] = useState({});
  const pageRef = useRef(1);

  // Load dynamic service categories on mount (cached)
  useEffect(() => {
    fetchServices().then(setServices);
  }, []);

  useEffect(() => {
    if (serviceType && serviceType !== 'all') setActiveFilter(serviceType);
  }, [serviceType]);

  const buildBaseQuery = useCallback(() => {
    let q = supabase
      .from('profiles')
      .select('id, name, phone, service_type, is_available, avg_rating, is_verified', { count: 'exact' })
      .eq('role', 'worker');
    if (activeFilter === 'online') {
      q = q.eq('is_available', true);
    } else if (activeFilter !== 'all') {
      q = q.eq('service_type', activeFilter);
    }
    return q.order('is_available', { ascending: false });
  }, [activeFilter]);

  const fetchJobCounts = useCallback(async (workerIds) => {
    if (!workerIds || workerIds.length === 0) return;
    const { data, error } = await supabase
      .from('bookings')
      .select('worker_id')
      .eq('status', 'completed')
      .in('worker_id', workerIds);
    if (logSupabaseError(error, 'Worker job counts load karte waqt')) return;
    const counts = {};
    (data || []).forEach(b => {
      counts[b.worker_id] = (counts[b.worker_id] || 0) + 1;
    });
    setJobCounts(prev => ({ ...prev, ...counts }));
  }, []);

  const fetchWorkers = useCallback(async () => {
    pageRef.current = 1;
    const { from, to } = getRangeForPage(1, PAGE_SIZE);
    const { data, error, count } = await buildBaseQuery().range(from, to);
    setLoading(false);
    setRefreshing(false);
    if (handleSupabaseError(error, 'Workers directory load karte waqt')) return;
    setWorkers(data || []);
    setHasMore((count || 0) > (data || []).length);
    fetchJobCounts((data || []).map(w => w.id));
  }, [buildBaseQuery, fetchJobCounts]);

  const fetchMoreWorkers = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    const nextPage = pageRef.current + 1;
    const { from, to } = getRangeForPage(nextPage, PAGE_SIZE);
    const { data, error, count } = await buildBaseQuery().range(from, to);
    setLoadingMore(false);
    if (handleSupabaseError(error, 'Aur workers load karte waqt')) return;
    if (data && data.length > 0) {
      pageRef.current = nextPage;
      setWorkers(prev => {
        const merged = dedupeById([...prev, ...data]);
        setHasMore((count || 0) > merged.length);
        return merged;
      });
      fetchJobCounts(data.map(w => w.id));
    } else {
      setHasMore(false);
    }
  }, [buildBaseQuery, loadingMore, hasMore, fetchJobCounts]);

  useEffect(() => { fetchWorkers(); }, [activeFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!search.trim()) { setFiltered(workers); return; }
    const q = search.toLowerCase();
    setFiltered(
      workers.filter(w =>
        w.name?.toLowerCase().includes(q) ||
        w.service_type?.toLowerCase().includes(q) ||
        w.phone?.includes(q)
      )
    );
  }, [workers, search]);

  const bookWorker = (worker) => {
    if (!worker.is_available) {
      Alert.alert('Offline', 'Yeh worker abhi offline hai. Online workers hi book ho saktay hain.');
      return;
    }
    navigation.navigate('Booking', {
      worker,
      preSelectedSubServices: selectedSubServices,
      startAtStep: selectedSubServices?.length > 0 ? 2 : 1,
    });
  };

  // Build filter chips: static + one per active service
  const filterChips = [
    ...STATIC_FILTERS,
    ...services.map(s => ({
      key: s.service_type,
      label: `${s.icon} ${s.display_name}`,
    })),
  ];

  if (loading) return <ActivityIndicator color="#F5A623" size="large" style={{ flex: 1, backgroundColor: '#F7F6F2' }} />;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>🔍 Karigar Directory</Text>
        <TextInput
          style={styles.searchBox}
          placeholder="Naam ya trade search karein..."
          value={search}
          onChangeText={setSearch}
          placeholderTextColor="#A09DB0"
        />
        <View style={styles.filtersRow}>
          {filterChips.map(f => (
            <TouchableOpacity
              key={f.key}
              style={[styles.chip, activeFilter === f.key && styles.chipActive]}
              onPress={() => setActiveFilter(f.key)}>
              <Text style={[styles.chipText, activeFilter === f.key && styles.chipTextActive]}>
                {f.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View style={styles.countRow}>
        <Text style={styles.countText}>{filtered.length} karigar mile</Text>
      </View>

      {filtered.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>🔍</Text>
          <Text style={styles.emptyTitle}>Koi karigar nahi mila</Text>
          <Text style={styles.emptyDesc}>Search ya filter change karein</Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={item => item.id}
          contentContainerStyle={{ padding: 14 }}
          removeClippedSubviews
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={5}
          onEndReached={fetchMoreWorkers}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator color="#F5A623" style={{ marginVertical: 16 }} />
            ) : null
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => { setRefreshing(true); fetchWorkers(); }}
              tintColor="#F5A623"
            />
          }
          renderItem={({ item }) => {
            const meta = getServiceMeta(services, item.service_type);
            return (
              <View style={styles.workerCard}>
                <TouchableOpacity
                  onPress={() => navigation.navigate('WorkerPublicProfile', { worker: item })}
                  activeOpacity={0.8}>
                  <View style={[styles.avatar, { backgroundColor: meta.color, borderColor: meta.accent }]}>
                    <Text style={styles.avatarText}>{item.name?.[0]?.toUpperCase()}</Text>
                    {item.is_available && <View style={styles.onlineDot} />}
                  </View>
                </TouchableOpacity>
                <View style={styles.workerInfo}>
                  <View style={styles.workerNameRow}>
                    <Text style={styles.workerName}>{item.name}</Text>
                    {item.is_verified && (
                      <View style={styles.verifiedBadge}>
                        <Text style={styles.verifiedBadgeText}>✓ Verified</Text>
                      </View>
                    )}
                  </View>
                  <View style={[styles.tradeBadge, { backgroundColor: meta.color }]}>
                    <Text style={[styles.tradeText, { color: meta.accent }]}>
                      {meta.icon} {item.service_type?.replace(/_/g, ' ')}
                    </Text>
                  </View>
                  <Text style={styles.workerPhone}>📞 {item.phone}</Text>
                  <Text style={[styles.statusText, { color: item.is_available ? '#22C55E' : '#A09DB0' }]}>
                    {item.is_available ? '● Available' : '● Offline'}
                  </Text>
                  {!!item.avg_rating && (
                    <Text style={styles.ratingText}>⭐ {Number(item.avg_rating).toFixed(1)}</Text>
                  )}
                  {jobCounts[item.id] > 0 && (
                    <Text style={styles.jobCountText}>{jobCounts[item.id]} kaam</Text>
                  )}
                </View>
                <TouchableOpacity
                  style={[styles.bookBtn, !item.is_available && styles.bookBtnOff]}
                  onPress={() => bookWorker(item)}>
                  <Text style={[styles.bookBtnText, !item.is_available && styles.bookBtnTextOff]}>
                    {item.is_available ? 'Book' : 'Offline'}
                  </Text>
                </TouchableOpacity>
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
  header: { backgroundColor: '#1C1C2E', paddingHorizontal: 16, paddingTop: 55, paddingBottom: 16 },
  title: { color: '#fff', fontSize: 20, fontWeight: '800', marginBottom: 12 },
  searchBox: {
    backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 12, padding: 12,
    color: '#fff', fontSize: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)',
    marginBottom: 12,
  },
  filtersRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)' },
  chipActive: { backgroundColor: '#F5A623', borderColor: '#F5A623' },
  chipText: { color: 'rgba(255,255,255,0.6)', fontSize: 12, fontWeight: '600' },
  chipTextActive: { color: '#000' },
  countRow: { paddingHorizontal: 16, paddingVertical: 10 },
  countText: { fontSize: 12, color: '#6B6980', fontWeight: '600' },
  workerCard: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff',
    borderRadius: 16, padding: 14, marginBottom: 10,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 2,
  },
  avatar: { width: 52, height: 52, borderRadius: 15, alignItems: 'center', justifyContent: 'center', marginRight: 12, borderWidth: 2, position: 'relative' },
  avatarText: { fontSize: 22, fontWeight: '800', color: '#1C1C2E' },
  onlineDot: { position: 'absolute', bottom: -2, right: -2, width: 13, height: 13, borderRadius: 7, backgroundColor: '#22C55E', borderWidth: 2, borderColor: '#fff' },
  workerInfo: { flex: 1 },
  workerNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  workerName: { fontSize: 15, fontWeight: '700', color: '#1C1C2E' },
  verifiedBadge: { backgroundColor: '#DCFCE7', borderRadius: 20, paddingHorizontal: 7, paddingVertical: 2 },
  verifiedBadgeText: { color: '#22C55E', fontSize: 11, fontWeight: '700' },
  tradeBadge: { alignSelf: 'flex-start', borderRadius: 20, paddingHorizontal: 8, paddingVertical: 2, marginBottom: 4 },
  tradeText: { fontSize: 11, fontWeight: '700' },
  workerPhone: { fontSize: 11, color: '#6B6980', marginBottom: 2 },
  statusText: { fontSize: 11, fontWeight: '600' },
  ratingText: { fontSize: 12, fontWeight: '700', color: '#F5A623', marginTop: 3 },
  jobCountText: { fontSize: 11, color: '#6B6980', marginTop: 1 },
  bookBtn: { backgroundColor: '#F5A623', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 9 },
  bookBtnOff: { backgroundColor: '#F3F4F6' },
  bookBtnText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  bookBtnTextOff: { color: '#A09DB0' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', marginTop: 60 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: '#1C1C2E', marginBottom: 6 },
  emptyDesc: { fontSize: 13, color: '#A09DB0' },
});
