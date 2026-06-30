import React, { useState, useEffect } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  ActivityIndicator, ScrollView, Switch, Alert
} from 'react-native';
import * as Location from 'expo-location';
import OfflineBanner from '../../components/OfflineBanner';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { handleSupabaseError, logSupabaseError } from '../../utils/errors';
import { selectBestWorker } from '../../utils/workers';
import { fetchServices, getServiceMeta } from '../../lib/services';
import { fetchPlatformSettings } from '../../lib/settings';

export default function CustomerHomeScreen({ navigation }) {
  const { profile, fetchProfile } = useAuth();
  const [services, setServices] = useState([]);
  const [servicesLoading, setServicesLoading] = useState(true);
  const [selectedService, setSelectedService] = useState(null);
  const [subServices, setSubServices] = useState([]);
  const [subServicesLoading, setSubServicesLoading] = useState(false);
  const [selectedSubServices, setSelectedSubServices] = useState([]);
  const [autoAssign, setAutoAssign] = useState(profile?.auto_assign_enabled ?? false);
  const [platformAutoAssignEnabled, setPlatformAutoAssignEnabled] = useState(true);
  const [autoAssignEnabled, setAutoAssignEnabled] = useState(true); // platform-level flag
  const [togglingAuto, setTogglingAuto] = useState(false);
  const [confirming, setConfirming] = useState(false);
  // FEATURE 3: separate loading states for the two buttons
  const [confirmingInstant, setConfirmingInstant] = useState(false);
  const [confirmingManual, setConfirmingManual] = useState(false);

  useEffect(() => {
    setAutoAssign(profile?.auto_assign_enabled ?? false);
  }, [profile?.auto_assign_enabled]);

  useEffect(() => {
    fetchServices()
      .then(data => { setServices(data); setServicesLoading(false); })
      .catch(() => setServicesLoading(false));
    fetchPlatformSettings()
      .then(s => setPlatformAutoAssignEnabled(s.feature_auto_assign !== 'false'))
      .catch(() => {});
    fetchPlatformSettings()
      .then(s => setAutoAssignEnabled(s.feature_auto_assign !== 'false'))
      .catch(() => {});
  }, []);

  const selectService = async (serviceKey) => {
    setSelectedService(serviceKey);
    setSelectedSubServices([]);
    setSubServicesLoading(true);
    const { data, error } = await supabase
      .from('sub_services')
      .select('id, name, price, description, is_general_visit')
      .eq('service_type', serviceKey)
      .eq('is_active', true)
      .order('sort_order');
    setSubServicesLoading(false);
    if (handleSupabaseError(error, 'Sub-services load karte waqt')) return;
    setSubServices(data || []);
  };

  const toggleSubService = (subService) => {
    setSelectedSubServices(prev => {
      const exists = prev.some(s => s.id === subService.id);
      if (exists) return prev.filter(s => s.id !== subService.id);
      return [...prev, subService];
    });
  };

  const totalPrice = selectedSubServices.reduce((sum, s) => sum + (s.price || 0), 0);

  // ─── FEATURE 2: Get customer GPS location (best-effort, silent) ──────────
  // Returns { lat, lng } if successful, null if permission denied or GPS fails.
  // Never throws — all errors are logged quietly so booking flow is never blocked.
  const getCustomerLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        logSupabaseError(
          { message: 'Location permission denied — falling back to rating-based selection' },
          'CustomerHome: location for booking'
        );
        return null;
      }
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      return {
        lat: position.coords.latitude,
        lng: position.coords.longitude,
      };
    } catch (err) {
      logSupabaseError(
        { message: err?.message || 'GPS fetch failed' },
        'CustomerHome: getCustomerLocation'
      );
      return null;
    }
  };
  // ─────────────────────────────────────────────────────────────────────────

  // ─── FEATURE 3 — Option A: "Abhi Chahiye 🚀" (instant auto-assign) ──────
  const handleInstantBook = async () => {
    if (selectedSubServices.length === 0) return;
    setConfirmingInstant(true);

    // FEATURE 2: fetch customer location (null = permission denied / GPS failed)
    const customerLocation = await getCustomerLocation();

    const settings = await fetchPlatformSettings().catch(() => ({}));
    const radiusKm = parseFloat(settings.worker_search_radius_km || '0') || null;

    const { worker, error } = await selectBestWorker(
      selectedService,
      customerLocation, // may be null — workers.js handles this gracefully
      radiusKm
    );
    setConfirmingInstant(false);

    if (handleSupabaseError(error, 'Worker dhundhte waqt')) return;

    if (!worker) {
      Alert.alert(
        'Worker Nahi Mila',
        'Aas paas koi worker online nahi. Worker choose karein ya baad mein try karein.'
      );
      return;
    }

    navigation.navigate('Booking', {
      worker,
      preSelectedSubServices: selectedSubServices,
      startAtStep: 2,
    });
  };
  // ─────────────────────────────────────────────────────────────────────────

  // ─── FEATURE 3 — Option B: "Worker Choose Karo 👷" (manual select) ──────
  const handleManualSelect = () => {
    if (selectedSubServices.length === 0) return;
    navigation.navigate('CustomerTabs', {
      screen: 'Directory',
      params: { serviceType: selectedService, selectedSubServices },
    });
  };
  // ─────────────────────────────────────────────────────────────────────────

  // Legacy single-confirm flow (kept intact for backward compat with auto-assign toggle)
  const confirmSelection = async () => {
    if (selectedSubServices.length === 0) return;
    setConfirming(true);

    if (autoAssign) {
      const settings = await fetchPlatformSettings().catch(() => ({}));
      const radiusKm = parseFloat(settings.worker_search_radius_km || '0') || null;
      const { worker, error } = await selectBestWorker(selectedService, null, radiusKm);
      setConfirming(false);
      if (handleSupabaseError(error, 'Worker auto-assign karte waqt')) return;
      if (!worker) {
        handleSupabaseError(
          { message: 'Abhi koi worker online nahi hai. Auto-assign off karke manual select karein ya baad mein try karein.' },
          'Worker Auto-Assign'
        );
        return;
      }
      navigation.navigate('Booking', {
        worker,
        preSelectedSubServices: selectedSubServices,
        startAtStep: 2,
      });
    } else {
      setConfirming(false);
      navigation.navigate('WorkerSelection', {
        serviceType: selectedService,
        selectedSubServices,
      });
    }
  };

  const toggleAutoAssign = async (val) => {
    const previousValue = autoAssign;
    setAutoAssign(val);
    setTogglingAuto(true);
    const { error } = await supabase
      .from('profiles')
      .update({ auto_assign_enabled: val })
      .eq('id', profile.id);
    setTogglingAuto(false);
    if (error) {
      setAutoAssign(previousValue);
      handleSupabaseError(error, 'Auto-assign setting save karte waqt');
      return;
    }
    await fetchProfile(profile.id);
  };

  const handleServiceTap = (key) => {
    if (key === selectedService) {
      setSelectedService(null);
      setSelectedSubServices([]);
      setSubServices([]);
    } else {
      selectService(key);
    }
  };

  const selectedSvcMeta = getServiceMeta(services, selectedService);

  // Any booking action in progress (legacy or new buttons)
  const anyConfirming = confirming || confirmingInstant || confirmingManual;

  return (
    <View style={styles.container}>
      <OfflineBanner />
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Assalam o Alaikum 👋</Text>
          <Text style={styles.name}>{profile?.name}</Text>
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: selectedSubServices.length > 0 ? 140 : 30 }}>
        <View style={styles.hero}>
          <Text style={styles.heroTitle}>Kaunsi Service{'\n'}Chahiye Aaj?</Text>
          <Text style={styles.heroSub}>Nearby skilled workers available hain</Text>
        </View>

        {/* Services grid — dynamic, wraps when >3 */}
        {servicesLoading ? (
          <View style={[styles.servicesGrid, { justifyContent: 'center', paddingVertical: 30 }]}>
            <ActivityIndicator color="#F5A623" />
          </View>
        ) : (
          <View style={[styles.servicesGrid, services.length > 3 && styles.servicesGridWrap]}>
            {services.map(s => {
              const meta = getServiceMeta(services, s.service_type);
              return (
                <TouchableOpacity
                  key={s.service_type}
                  style={[
                    styles.serviceCard,
                    services.length > 3 && styles.serviceCardWide,
                    selectedService === s.service_type && { borderColor: meta.accent, borderWidth: 2 },
                  ]}
                  onPress={() => handleServiceTap(s.service_type)}>
                  <View style={[styles.serviceIconWrap, { backgroundColor: meta.color }]}>
                    <Text style={styles.serviceIcon}>{meta.icon}</Text>
                  </View>
                  <Text style={styles.serviceLabel}>{meta.label}</Text>
                  {selectedService === s.service_type && (
                    <View style={[styles.selectedBadge, { backgroundColor: meta.accent }]}>
                      <Text style={styles.selectedBadgeText}>✓</Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {platformAutoAssignEnabled && (
        <View style={styles.autoCard}>
          <View style={{ flex: 1 }}>
            <Text style={styles.autoTitle}>🤖 Auto-Assign Worker</Text>
            <Text style={styles.autoSub}>
              {autoAssign
                ? 'Confirm karte hi system worker assign kar dega'
                : 'Confirm karne ke baad aap khud worker choose karein ge'}
            </Text>
          </View>
          <Switch
            value={autoAssign}
            onValueChange={toggleAutoAssign}
            trackColor={{ false: '#D1D0D8', true: '#22C55E' }}
            thumbColor="#fff"
            disabled={togglingAuto}
          />
        </View>
        )}

        {selectedService && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>{selectedSvcMeta.icon} Kaam Select Karein</Text>
              <Text style={styles.multiHint}>Multiple select kar sakte hain</Text>
            </View>

            {subServicesLoading ? (
              <ActivityIndicator color={selectedSvcMeta.accent} style={{ marginTop: 20 }} />
            ) : subServices.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyIcon}>📋</Text>
                <Text style={styles.emptyTitle}>Koi service nahi mili</Text>
                <Text style={styles.emptyDesc}>Admin se contact karein</Text>
              </View>
            ) : (
              subServices.map(s => {
                const isChecked = selectedSubServices.some(sel => sel.id === s.id);
                return (
                  <TouchableOpacity
                    key={s.id}
                    style={[
                      styles.subServiceCard,
                      isChecked && {
                        borderColor: selectedSvcMeta.accent,
                        backgroundColor: selectedSvcMeta.color,
                      },
                    ]}
                    onPress={() => toggleSubService(s)}>
                    <View style={[
                      styles.checkbox,
                      isChecked && { backgroundColor: selectedSvcMeta.accent, borderColor: selectedSvcMeta.accent },
                    ]}>
                      {isChecked && <Text style={styles.checkboxTick}>✓</Text>}
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={styles.subServiceNameRow}>
                        <Text style={[
                          styles.subServiceName,
                          isChecked && { color: selectedSvcMeta.accent, fontWeight: '800' },
                        ]}>
                          {s.name}
                        </Text>
                        {s.is_general_visit && (
                          <View style={styles.defaultTag}>
                            <Text style={styles.defaultTagText}>DEFAULT</Text>
                          </View>
                        )}
                      </View>
                      {s.description ? (
                        <Text style={styles.subServiceDesc}>{s.description}</Text>
                      ) : null}
                    </View>
                    <Text style={[styles.subServicePrice, { color: selectedSvcMeta.accent }]}>
                      Rs. {s.price}
                    </Text>
                  </TouchableOpacity>
                );
              })
            )}
          </View>
        )}

        {!selectedService && (
          <View style={styles.hintCard}>
            <Text style={styles.hintText}>👆 Upar service select karein</Text>
          </View>
        )}
      </ScrollView>

      {/* ── FEATURE 3: Hybrid booking action bar ─────────────────────────── */}
      {selectedSubServices.length > 0 && (
        <View style={styles.confirmBar}>
          {/* Price summary row */}
          <View style={styles.confirmBarSummary}>
            <Text style={styles.confirmBarCount}>{selectedSubServices.length} kaam select kiye</Text>
            <Text style={[styles.confirmBarPrice, { color: selectedSvcMeta.accent }]}>
              Total: Rs. {totalPrice}
            </Text>
          </View>

          {/* Two booking buttons */}
          <View style={styles.bookingBtnsRow}>
            {/* Option A — Instant (primary, filled) */}
            <TouchableOpacity
              style={[
                styles.instantBtn,
                { backgroundColor: selectedSvcMeta.accent },
                anyConfirming && styles.btnDisabled,
              ]}
              onPress={handleInstantBook}
              disabled={anyConfirming}>
              {confirmingInstant
                ? <ActivityIndicator color="#fff" size="small" />
                : (
                  <View style={styles.btnInner}>
                    <Text style={styles.instantBtnIcon}>🚀</Text>
                    <View>
                      <Text style={styles.instantBtnTitle}>Abhi Chahiye</Text>
                      <Text style={styles.instantBtnSub}>Nearest worker auto-assign</Text>
                    </View>
                  </View>
                )
              }
            </TouchableOpacity>

            {/* Option B — Manual select (secondary, outlined) */}
            <TouchableOpacity
              style={[
                styles.manualBtn,
                { borderColor: selectedSvcMeta.accent },
                anyConfirming && styles.btnDisabled,
              ]}
              onPress={handleManualSelect}
              disabled={anyConfirming}>
              {confirmingManual
                ? <ActivityIndicator color={selectedSvcMeta.accent} size="small" />
                : (
                  <View style={styles.btnInner}>
                    <Text style={styles.manualBtnIcon}>👷</Text>
                    <View>
                      <Text style={[styles.manualBtnTitle, { color: selectedSvcMeta.accent }]}>Worker Choose Karo</Text>
                      <Text style={styles.manualBtnSub}>Directory se select karein</Text>
                    </View>
                  </View>
                )
              }
            </TouchableOpacity>
          </View>
        </View>
      )}
      {/* ────────────────────────────────────────────────────────────────── */}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F6F2' },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 20, paddingTop: 55, paddingBottom: 16, backgroundColor: '#1C1C2E',
  },
  greeting: { color: 'rgba(255,255,255,0.5)', fontSize: 12 },
  name: { color: '#fff', fontSize: 18, fontWeight: '800' },
  hero: { backgroundColor: '#1C1C2E', paddingHorizontal: 20, paddingBottom: 28 },
  heroTitle: { fontSize: 26, fontWeight: '800', color: '#fff', lineHeight: 34 },
  heroSub: { color: 'rgba(255,255,255,0.4)', fontSize: 13, marginTop: 6 },
  servicesGrid: {
    flexDirection: 'row', gap: 10, padding: 16, backgroundColor: '#1C1C2E',
    borderBottomLeftRadius: 24, borderBottomRightRadius: 24,
  },
  servicesGridWrap: { flexWrap: 'wrap' },
  serviceCard: {
    flex: 1, minWidth: 90, backgroundColor: '#fff', borderRadius: 16, padding: 12,
    alignItems: 'center', borderWidth: 1, borderColor: 'transparent', position: 'relative',
  },
  serviceCardWide: { flexBasis: '28%', flexGrow: 0 },
  serviceIconWrap: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  serviceIcon: { fontSize: 24 },
  serviceLabel: { fontSize: 12, fontWeight: '700', color: '#1C1C2E', textAlign: 'center' },
  selectedBadge: {
    position: 'absolute', top: 6, right: 6, width: 18, height: 18,
    borderRadius: 9, alignItems: 'center', justifyContent: 'center',
  },
  selectedBadgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  autoCard: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff',
    marginHorizontal: 16, marginTop: 14, borderRadius: 14, padding: 14,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 1,
    borderWidth: 1, borderColor: '#EEECEA',
  },
  autoTitle: { fontSize: 13, fontWeight: '700', color: '#1C1C2E', marginBottom: 3 },
  autoSub: { fontSize: 11, color: '#6B6980' },
  section: { padding: 16 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#1C1C2E' },
  multiHint: { fontSize: 11, color: '#A09DB0', fontWeight: '600' },
  subServiceCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#fff', borderRadius: 14, padding: 16, marginBottom: 10,
    borderWidth: 2, borderColor: '#EEECEA',
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 4, elevation: 1,
  },
  checkbox: {
    width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: '#D1D0D8',
    alignItems: 'center', justifyContent: 'center',
  },
  checkboxTick: { color: '#fff', fontSize: 13, fontWeight: '800' },
  subServiceNameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  subServiceName: { fontSize: 14, fontWeight: '700', color: '#1C1C2E' },
  subServiceDesc: { fontSize: 11, color: '#A09DB0', marginTop: 3 },
  defaultTag: { backgroundColor: '#FEF3DC', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 },
  defaultTagText: { fontSize: 8, fontWeight: '800', color: '#D4851A' },
  subServicePrice: { fontSize: 15, fontWeight: '800' },
  emptyCard: { backgroundColor: '#fff', borderRadius: 16, padding: 32, alignItems: 'center' },
  emptyIcon: { fontSize: 40, marginBottom: 12 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: '#1C1C2E', marginBottom: 4 },
  emptyDesc: { fontSize: 13, color: '#A09DB0' },
  hintCard: { margin: 16, backgroundColor: '#fff', borderRadius: 16, padding: 24, alignItems: 'center' },
  hintText: { color: '#A09DB0', fontSize: 14 },

  // ── FEATURE 3: Hybrid action bar styles ──────────────────────────────────
  confirmBar: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: '#fff', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 28,
    borderTopWidth: 1, borderTopColor: '#EEECEA',
    shadowColor: '#000', shadowOffset: { width: 0, height: -2 }, shadowOpacity: 0.08, shadowRadius: 10, elevation: 8,
  },
  confirmBarSummary: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginBottom: 12,
  },
  confirmBarCount: { fontSize: 12, color: '#6B6980', fontWeight: '600' },
  confirmBarPrice: { fontSize: 17, fontWeight: '800' },
  bookingBtnsRow: {
    flexDirection: 'row', gap: 10,
  },
  instantBtn: {
    flex: 1, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14,
    alignItems: 'center', justifyContent: 'center', minHeight: 60,
  },
  manualBtn: {
    flex: 1, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14,
    alignItems: 'center', justifyContent: 'center', minHeight: 60,
    borderWidth: 2, backgroundColor: 'transparent',
  },
  btnInner: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
  },
  btnDisabled: { opacity: 0.6 },
  instantBtnIcon: { fontSize: 22 },
  instantBtnTitle: { color: '#fff', fontWeight: '800', fontSize: 13 },
  instantBtnSub: { color: 'rgba(255,255,255,0.75)', fontSize: 10, marginTop: 1 },
  manualBtnIcon: { fontSize: 22 },
  manualBtnTitle: { fontWeight: '800', fontSize: 13 },
  manualBtnSub: { color: '#A09DB0', fontSize: 10, marginTop: 1 },
  // ────────────────────────────────────────────────────────────────────────
});
