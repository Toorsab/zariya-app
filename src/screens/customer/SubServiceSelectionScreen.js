import React, { useState, useEffect, useCallback } from 'react';
import { View, ScrollView, StyleSheet } from 'react-native';
import { Text, Icon } from '../../components/ui';
import ScreenHeader from '../../components/ScreenHeader';
import OfflineBanner from '../../components/OfflineBanner';
import SubServiceList from '../../components/customer/SubServiceList';
import BookingConfirmBar from '../../components/customer/BookingConfirmBar';
import { fetchSubServices as fetchSubServicesCached } from '../../lib/subServices';
import { fetchServices, getServiceMeta } from '../../lib/services';
import { logSupabaseError } from '../../utils/errors';
import { spacing } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
import { useScreenTracking } from '../../hooks/useScreenTracking';
import { useAuth } from '../../context';

// Phase 2 — sub-services used to render inline on CustomerHomeScreen right
// below the service icon grid. This screen owns that same picker (Phase 1's
// SubServiceList) on its own dedicated screen instead, reached by tapping a
// service icon on Home. Owns its own cart state locally; the "Continue" CTA
// hands the cart off to WorkerSelection or Booking exactly like Home's old
// inline flow did (same nav param shapes, same auto-assign branching).
export default function SubServiceSelectionScreen({
  route,
  navigation
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  const {
    serviceType
  } = route.params || {};
  const {
    profile
  } = useAuth();
  const {
    track,
    reportLoaded
  } = useScreenTracking('SubServiceSelection', {
    service_type: serviceType
  });
  const [services, setServices] = useState([]);
  const [subServices, setSubServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [cartItems, setCartItems] = useState([]); // { subService, qty }[]
  const [confirming, setConfirming] = useState(false);
  const autoAssign = profile?.auto_assign_enabled ?? false;
  const meta = getServiceMeta(services, serviceType);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    const {
      data,
      error: err
    } = await fetchSubServicesCached(serviceType, 'id, name, price, description, is_general_visit, image_url, inclusions, exclusions');
    setLoading(false);
    if (logSupabaseError(err, 'Sub-services load karte waqt')) {
      setError(true);
      reportLoaded({
        result: 'error'
      });
      return;
    }
    setSubServices(data || []);
    reportLoaded({
      result: 'success',
      sub_service_count: (data || []).length
    });
  }, [serviceType, reportLoaded]);
  useEffect(() => {
    fetchServices().then(setServices);
    load();
  }, [load]);

  const onQtyChange = (subService, qty) => {
    setCartItems(prev => {
      const withoutThis = prev.filter(item => item.subService.id !== subService.id);
      if (qty <= 0) return withoutThis;
      return [...withoutThis, { subService, qty }];
    });
  };
  const selectedSubServices = cartItems.flatMap(item => Array(item.qty).fill(item.subService));
  const totalPrice = selectedSubServices.reduce((sum, s) => sum + (s.price || 0), 0);

  const confirmSelection = () => {
    if (selectedSubServices.length === 0) return;
    setConfirming(true);
    track('sub_service_selection_confirmed', {
      service_type: serviceType,
      item_count: selectedSubServices.length,
      auto_assign: autoAssign
    });
    if (autoAssign) {
      navigation.navigate('Booking', {
        serviceType,
        preSelectedSubServices: selectedSubServices,
        startAtStep: 2,
        instant: true
      });
    } else {
      navigation.navigate('WorkerSelection', {
        serviceType,
        selectedSubServices
      });
    }
    setConfirming(false);
  };

  return <View style={styles.container}>
      <ScreenHeader title={meta.label || 'Select Work'} onBack={() => navigation.goBack()} />
      <OfflineBanner />

      <View style={styles.headerRow}>
        <Text style={{
        color: colors.text.primary,
        fontSize: 16,
        fontWeight: '800'
      }}>
          <Icon name={meta.iconName} size="sm" color="primary" /> Select Work
        </Text>
        <Text style={{
        color: colors.text.muted,
        fontSize: 11,
        fontWeight: '600'
      }}>
          You can select multiple
        </Text>
      </View>

      <ScrollView style={styles.listWrap} contentContainerStyle={{ paddingBottom: spacing.xl }} showsVerticalScrollIndicator={false}>
        <SubServiceList subServices={subServices} loading={loading} error={error} cartItems={cartItems} accentColor={meta.accent} tintColor={meta.color} onQtyChange={onQtyChange} onRetry={load} />
      </ScrollView>

      {selectedSubServices.length > 0 && <BookingConfirmBar count={selectedSubServices.length} totalPrice={totalPrice} accentColor={meta.accent} autoAssign={autoAssign} confirming={confirming} disabled={confirming} onConfirm={confirmSelection} />}
    </View>;
}
const createStyles = colors => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface.background
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm
  },
  listWrap: {
    flex: 1,
    paddingHorizontal: spacing.lg
  }
});
