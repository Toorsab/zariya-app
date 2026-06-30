import React, { useState, useEffect } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  ActivityIndicator, FlatList
} from 'react-native';
import { supabase } from '../../lib/supabase';
import { handleSupabaseError } from '../../utils/errors';
import { fetchServices, getServiceMeta } from '../../lib/services';

export default function WorkerSelectionScreen({ route, navigation }) {
  const { serviceType, selectedSubServices = [] } = route.params || {};
  const [workers, setWorkers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [services, setServices] = useState([]);

  const totalPrice = selectedSubServices.reduce((sum, s) => sum + (s.price || 0), 0);

  useEffect(() => {
    // fetchServices is cached — no extra DB hit after first call in session
    fetchServices().then(setServices);
    fetchWorkers();
  }, []);

  const fetchWorkers = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('profiles')
      .select('id, name, phone, service_type, is_verified, is_available, avg_rating, city')
      .eq('role', 'worker')
      .eq('service_type', serviceType)
      .eq('is_available', true);
    setLoading(false);
    if (handleSupabaseError(error, 'Workers list load karte waqt')) return;
    setWorkers(data || []);
  };

  const selectWorker = (worker) => {
    navigation.navigate('Booking', {
      worker,
      preSelectedSubServices: selectedSubServices,
      startAtStep: 2,
    });
  };

  const meta = getServiceMeta(services, serviceType);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backBtn}>← Wapas</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Worker Select Karein</Text>
        <View style={{ width: 60 }} />
      </View>

      <View style={styles.summaryCard}>
        <Text style={styles.summaryTitle}>{meta.icon} {selectedSubServices.length} Kaam Select Kiye</Text>
        <Text style={styles.summaryNames} numberOfLines={2}>
          {selectedSubServices.map(s => s.name).join(' + ')}
        </Text>
        <Text style={[styles.summaryPrice, { color: meta.accent }]}>Total: Rs. {totalPrice}</Text>
      </View>

      {loading ? (
        <ActivityIndicator color={meta.accent} size="large" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={workers}
          keyExtractor={item => item.id}
          contentContainerStyle={{ padding: 16 }}
          removeClippedSubviews
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={5}
          ListHeaderComponent={
            <Text style={styles.listHeader}>{workers.length} workers available</Text>
          }
          ListEmptyComponent={
            <View style={styles.emptyCard}>
              <Text style={styles.emptyIcon}>😔</Text>
              <Text style={styles.emptyTitle}>Abhi koi worker nahi</Text>
              <Text style={styles.emptyDesc}>Thodi dair baad dobara check karein</Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.workerCard}>
              <View style={styles.workerAvatar}>
                <Text style={styles.avatarText}>{item.name?.[0]?.toUpperCase()}</Text>
              </View>
              <View style={styles.workerInfo}>
                <View style={styles.workerNameRow}>
                  <Text style={styles.workerName}>{item.name}</Text>
                  {item.is_verified && (
                    <View style={styles.verifiedBadge}>
                      <Text style={styles.verifiedBadgeText}>✓ Verified</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.workerPhone}>📞 {item.phone}</Text>
                <View style={styles.availBadge}>
                  <View style={styles.availDot} />
                  <Text style={styles.availText}>Available</Text>
                </View>
              </View>
              <TouchableOpacity
                style={[styles.bookBtn, { backgroundColor: meta.accent }]}
                onPress={() => selectWorker(item)}>
                <Text style={styles.bookBtnText}>Select →</Text>
              </TouchableOpacity>
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F6F2' },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, paddingTop: 55, paddingBottom: 16, backgroundColor: '#1C1C2E',
  },
  backBtn: { color: '#F5A623', fontSize: 14, fontWeight: '600' },
  headerTitle: { color: '#fff', fontSize: 16, fontWeight: '800' },
  summaryCard: {
    backgroundColor: '#fff', margin: 16, marginBottom: 0, borderRadius: 14, padding: 14,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 1,
  },
  summaryTitle: { fontSize: 14, fontWeight: '800', color: '#1C1C2E', marginBottom: 4 },
  summaryNames: { fontSize: 12, color: '#6B6980', marginBottom: 6 },
  summaryPrice: { fontSize: 15, fontWeight: '800' },
  listHeader: { fontSize: 12, color: '#A09DB0', fontWeight: '600', marginBottom: 12 },
  workerCard: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff',
    borderRadius: 16, padding: 14, marginBottom: 10,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 2,
  },
  workerAvatar: {
    width: 48, height: 48, borderRadius: 24, backgroundColor: '#F5A623',
    alignItems: 'center', justifyContent: 'center', marginRight: 12,
  },
  avatarText: { color: '#fff', fontWeight: '800', fontSize: 20 },
  workerInfo: { flex: 1 },
  workerNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  workerName: { fontSize: 15, fontWeight: '700', color: '#1C1C2E' },
  verifiedBadge: { backgroundColor: '#DCFCE7', borderRadius: 20, paddingHorizontal: 7, paddingVertical: 2 },
  verifiedBadgeText: { color: '#22C55E', fontSize: 11, fontWeight: '700' },
  workerPhone: { fontSize: 12, color: '#6B6980', marginTop: 2 },
  availBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  availDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#22C55E' },
  availText: { fontSize: 11, color: '#22C55E', fontWeight: '600' },
  bookBtn: { borderRadius: 12, paddingHorizontal: 16, paddingVertical: 10 },
  bookBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  emptyCard: { backgroundColor: '#fff', borderRadius: 16, padding: 32, alignItems: 'center', marginTop: 20 },
  emptyIcon: { fontSize: 40, marginBottom: 12 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: '#1C1C2E', marginBottom: 4 },
  emptyDesc: { fontSize: 13, color: '#A09DB0' },
});
