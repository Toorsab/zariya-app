import React, { useState, useEffect, useCallback } from 'react';
import {
  View, StyleSheet, FlatList
} from 'react-native';
import { supabase } from '../../lib/supabase';
import { logSupabaseError } from '../../utils/errors';
import { fetchServices, getServiceMeta } from '../../lib/services';
import { Text, Card, LoadingState, ErrorState, EmptyState, Icon } from '../../components/ui';
import ScreenHeader from '../../components/ScreenHeader';
import OfflineBanner from '../../components/OfflineBanner';
import WorkerListItem from '../../components/customer/WorkerListItem';
import { colors, spacing, radii } from '../../theme/tokens';
import { useScreenTracking } from '../../hooks/useScreenTracking';
import { useAuth } from '../../context';

export default function WorkerSelectionScreen({ route, navigation }) {
  const { serviceType, selectedSubServices = [] } = route.params || {};
  const { profile } = useAuth();
  const { track, reportLoaded } = useScreenTracking('WorkerSelection', { service_type: serviceType });
  const [workers, setWorkers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [services, setServices] = useState([]);
  // Surfaces a retry option inline when the fetch fails, instead of a
  // transient Alert with no way to retry without leaving the screen.
  const [error, setError] = useState(null);

  const totalPrice = selectedSubServices.reduce((sum, s) => sum + (s.price || 0), 0);

  const fetchWorkers = useCallback(async () => {
    setLoading(true);
    setError(null);
    // is_verified is a HARD filter (matches selectBestWorker's auto-assign
    // logic) — an unverified worker (CNIC not yet approved by admin) should
    // never be selectable by a customer, manually or automatically.
    // city_id is the same tier (C1 fix) — same fail-open-with-warning
    // behavior as selectBestWorker() when the customer has no city_id yet.
    if (!profile?.city_id) {
      logSupabaseError(
        { message: 'WorkerSelectionScreen: customer has no city_id — city filter skipped' },
        'fetchWorkers'
      );
    }
    let query = supabase
      .from('profiles')
      .select('id, name, service_type, is_verified, is_available, avg_rating, city, city_id')
      .eq('role', 'worker')
      .eq('service_type', serviceType)
      .eq('is_available', true)
      .eq('is_verified', true);
    if (profile?.city_id) {
      query = query.eq('city_id', profile.city_id);
    }
    const { data, error } = await query;
    setLoading(false);
    // UX FIX: inline retry instead of Alert for this list fetch.
    if (logSupabaseError(error, 'Workers list load karte waqt')) {
      setError('Workers load nahi ho sakay. Internet check karein.');
      reportLoaded({ result: 'error' });
      return;
    }
    setWorkers(data || []);
    reportLoaded({ result: 'success', worker_count: (data || []).length });
  }, [profile?.city_id, serviceType, reportLoaded]);

  useEffect(() => {
    // fetchServices is cached — no extra DB hit after first call in session
    fetchServices().then(setServices);
    fetchWorkers();
  }, [fetchWorkers]);


  const viewWorkerProfile = useCallback((worker) => {
    track('worker_profile_viewed', { worker_id: worker.id, service_type: serviceType });
    navigation.navigate('WorkerPublicProfile', {
      worker,
      selectedSubServices,
      startAtStep: 2,
    });
  }, [navigation, selectedSubServices, serviceType, track]);

  const selectWorker = useCallback((worker) => {
    track('worker_selected', {
      worker_id: worker.id,
      service_type: serviceType,
      avg_rating: worker.avg_rating ?? null,
    });
    navigation.navigate('Booking', {
      worker,
      preSelectedSubServices: selectedSubServices,
      startAtStep: 2,
    });
  }, [navigation, selectedSubServices, serviceType, track]);

  const meta = getServiceMeta(services, serviceType);

  // UX-only: sort for DISPLAY ORDER by rating so the best-reviewed worker
  // appears first — this reorders the already-fetched array, it does not
  // change what's fetched or how selectWorker/booking behaves.
  // NOTE: distance isn't part of this comparison — this screen's current
  // query/params don't include the customer's location or worker
  // coordinates, so a real distance figure isn't available here without
  // adding a new data source, which is outside a UX-only pass. Flagging
  // this rather than fabricating a number.
  const sortedWorkers = [...workers].sort((a, b) => (b.avg_rating || 0) - (a.avg_rating || 0));
  const topRatedId = sortedWorkers[0]?.id;

  // PERFORMANCE: stable renderItem reference (was an inline arrow function
  // recreated every render) + the row itself is now a React.memo'd
  // component (WorkerListItem), so unaffected rows skip re-rendering.
  const renderWorkerItem = useCallback(({ item }) => (
    <WorkerListItem
      item={item}
      isTopRated={item.id === topRatedId && item.avg_rating > 0}
      accentColor={meta.accent}
      onSelect={selectWorker}
      onViewProfile={viewWorkerProfile}
    />
  ), [topRatedId, meta.accent, selectWorker, viewWorkerProfile]);

  return (
    <View style={styles.container}>
      <ScreenHeader title="Worker Select Karein" onBack={() => navigation.goBack()} />
      <OfflineBanner />

      <Card style={styles.summaryCard}>
        <Text variant="bodyStrong" style={styles.summaryTitle}>
          <Icon name={meta.iconName} size="sm" color="secondary" /> {selectedSubServices.length} Kaam Select Kiye
        </Text>
        <Text variant="caption" color="secondary" numberOfLines={2} style={styles.summaryNames}>
          {selectedSubServices.map(s => s.name).join(' + ')}
        </Text>
        <Text variant="h3" style={{ color: meta.accent }}>Total: Rs. {totalPrice}</Text>
      </Card>

      {loading ? (
        <LoadingState fullScreen={false} color={meta.accent} message="Workers dhoonde ja rahe hain..." />
      ) : error ? (
        <ErrorState fullScreen={false} message={error} onRetry={fetchWorkers} />
      ) : (
        <FlatList
          data={sortedWorkers}
          keyExtractor={item => item.id}
          contentContainerStyle={{ padding: spacing.lg }}
          removeClippedSubviews
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={5}
          ListHeaderComponent={
            <Text variant="caption" color="muted" style={styles.listHeader}>
              {sortedWorkers.length} workers available
            </Text>
          }
          ListEmptyComponent={
            <EmptyState
              fullScreen={false}
              icon="frown"
              title="Abhi koi worker nahi"
              desc="Thodi dair baad dobara check karein"
              actionLabel="Wapas Jayein"
              onAction={() => navigation.goBack()}
            />
          }
          renderItem={renderWorkerItem}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface.background },
  summaryCard: { margin: spacing.lg, marginBottom: 0, padding: spacing.md },
  summaryTitle: { marginBottom: spacing.xs },
  summaryNames: { marginBottom: spacing.xs },
  listHeader: { marginBottom: spacing.md },
  loadingWrap: { alignItems: 'center', marginTop: 60 },
  retryBtn: { borderRadius: radii.md, paddingHorizontal: spacing.xl, paddingVertical: spacing.md },
  backBtn: { paddingVertical: spacing.sm },
  emptyCard: { padding: spacing.xxl, alignItems: 'center', marginTop: spacing.xl },
  emptyIcon: { fontSize: 40, marginBottom: spacing.md },
});
