import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput,
  ScrollView, Alert, ActivityIndicator, KeyboardAvoidingView, Platform
} from 'react-native';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { fetchPlatformSettings } from '../../lib/settings';
import { fetchServices, getServiceMeta } from '../../lib/services';
import { handleSupabaseError, logSupabaseError } from '../../utils/errors';

const TIME_SLOTS = [
  { key: 'morning', icon: '🌅', label: 'Subah', range: '8:00am – 12:00pm' },
  { key: 'afternoon', icon: '☀️', label: 'Dopahar', range: '12:00pm – 5:00pm' },
  { key: 'evening', icon: '🌙', label: 'Shaam', range: '5:00pm – 9:00pm' },
];

// Builds the next 7 days starting today, with "Aaj"/"Kal"/"Parson" labels
// for the first 3 and "DD MMM" for the rest.
function buildNext7Days() {
  const days = [];
  const dayLabels = ['Aaj', 'Kal', 'Parson'];
  for (let i = 0; i < 7; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    const label = i < 3 ? dayLabels[i] : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
    days.push({ date: d, label, iso: d.toISOString().slice(0, 10) });
  }
  return days;
}

function timeSlotLabel(slotKey) {
  const slot = TIME_SLOTS.find(s => s.key === slotKey);
  return slot ? `${slot.icon} ${slot.label} (${slot.range})` : '—';
}

function formatScheduledDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso + 'T00:00:00');
  return d.toLocaleDateString('en-PK', { weekday: 'short', day: 'numeric', month: 'short' });
}

export default function BookingScreen({ route, navigation }) {
  // NOTE: preSelectedSubServices is now an ARRAY (multi-select support),
  // replacing the old single preSelectedSubService object.
  const { worker, preSelectedSubServices, startAtStep } = route.params || {};
  const { profile } = useAuth();

  const hasPreSelection = Array.isArray(preSelectedSubServices) && preSelectedSubServices.length > 0;
  const initialStep = startAtStep || (hasPreSelection ? 2 : 1);

  const [step, setStep] = useState(initialStep);
  const [subServices, setSubServices] = useState([]);
  const [loadingServices, setLoadingServices] = useState(!hasPreSelection);
  // selectedServices is always an ARRAY now, whether pre-selected or chosen manually in step 1
  const [selectedServices, setSelectedServices] = useState(hasPreSelection ? preSelectedSubServices : []);
  const [address, setAddress] = useState('');
  const [loading, setLoading] = useState(false);
  const [bookingDone, setBookingDone] = useState(false);
  const [minJobValue, setMinJobValue] = useState(0);
  // FEATURE: booking date + time slot
  const [next7Days] = useState(buildNext7Days);
  const [selectedDate, setSelectedDate] = useState(null); // iso date string, e.g. '2026-06-27'
  const [selectedSlot, setSelectedSlot] = useState(null); // 'morning' | 'afternoon' | 'evening'
  const [services, setServices] = useState([]);

  // getServiceMeta() already returns the safe defaults (icon='🔧', color='#F7F6F2',
  // accent='#F5A623') when services is empty (still loading) or the type is unknown.
  const { icon, color: bg, accent } = getServiceMeta(services, worker?.service_type);

  const totalPrice = selectedServices.reduce((sum, s) => sum + (s.price || 0), 0);
  const combinedName = selectedServices.map(s => s.name).join(' + ');

  useEffect(() => {
    fetchPlatformSettings()
      .then(s => {
        setMinJobValue(parseInt(s.min_job_value || '0', 10));
      })
      .catch(e => logSupabaseError({ message: e?.message }, 'Platform settings load karte waqt'));
    fetchServices()
      .then(setServices)
      .catch(e => logSupabaseError({ message: e?.message }, 'Services load karte waqt'));
    if (!hasPreSelection && worker) {
      fetchSubServices();
    }
  }, []);

  const fetchSubServices = async () => {
    if (!worker) return;
    setLoadingServices(true);
    const { data, error } = await supabase
      .from('sub_services')
      .select('id, name, price, description, service_type, is_active, sort_order, is_general_visit')
      .eq('service_type', worker.service_type)
      .eq('is_active', true)
      .order('sort_order');
    setLoadingServices(false);
    if (handleSupabaseError(error, 'Services load karte waqt')) return;
    setSubServices(data || []);
  };

  // Multi-select toggle for step 1 (manual flow only)
  const toggleService = (s) => {
    setSelectedServices(prev => {
      const exists = prev.some(sel => sel.id === s.id);
      if (exists) return prev.filter(sel => sel.id !== s.id);
      return [...prev, s];
    });
  };

  const confirmBooking = async () => {
    if (!address.trim()) { Alert.alert('Error', 'Address likhna zaroori hai'); return; }
    if (selectedServices.length === 0) { Alert.alert('Error', 'Koi service select nahi ki'); return; }
    if (!selectedDate || !selectedSlot) { Alert.alert('Error', 'Date aur time slot select karna zaroori hai'); return; }

    if (minJobValue > 0 && totalPrice < minJobValue) {
      Alert.alert(
        'Price Kam Hai',
        `Is booking ki minimum price Rs. ${minJobValue} honi chahiye. Koi aur kaam add karein.`
      );
      return;
    }

    setLoading(true);
    try {
      const settings = await fetchPlatformSettings();
      const commissionPct = parseFloat(settings.commission_percent || '15');
      const price = totalPrice;
      const commissionAmount = Math.round((price * commissionPct) / 100);
      const workerEarning = price - commissionAmount;

      const { error } = await supabase.from('bookings').insert({
        customer_id: profile.id,
        worker_id: worker.id,
        service_type: worker.service_type,
        address: address.trim(),
        description: combinedName,
        // sub_service_id keeps the FIRST selected id for backward compatibility
        // with existing queries/admin panel columns that expect a single uuid.
        sub_service_id: selectedServices[0]?.id,
        sub_service_name: combinedName,
        // Full list of selected sub-service ids, for accurate reporting later.
        sub_service_ids: selectedServices.map(s => s.id),
        price,
        commission_percent: commissionPct,
        commission_amount: commissionAmount,
        worker_earning: workerEarning,
        status: 'pending',
        scheduled_date: selectedDate,
        scheduled_time_slot: selectedSlot,
      });
      if (error) throw error;
      setBookingDone(true);
    } catch (e) {
      Alert.alert('Error', e.message);
    } finally {
      setLoading(false);
    }
  };

  // SUCCESS SCREEN
  if (bookingDone) {
    return (
      <View style={styles.successContainer}>
        <View style={styles.successCard}>
          <Text style={styles.successEmoji}>🎉</Text>
          <Text style={styles.successTitle}>Booking Ho Gayi!</Text>
          <Text style={styles.successDesc}>
            {worker.name} ko aapki request bhej di gayi hai.{'\n'}Woh jald hi confirm karenge.
          </Text>
          <View style={styles.successInfo}>
            <View style={styles.successRow}>
              <Text style={styles.successLabel}>Worker</Text>
              <Text style={styles.successValue}>{worker.name}</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.successRow}>
              <Text style={styles.successLabel}>Services</Text>
              <Text style={styles.successValue}>{combinedName}</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.successRow}>
              <Text style={styles.successLabel}>Price</Text>
              <Text style={[styles.successValue, { color: '#22C55E', fontWeight: '800' }]}>
                Rs. {totalPrice}
              </Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.successRow}>
              <Text style={styles.successLabel}>Date &amp; Time</Text>
              <Text style={styles.successValue}>
                {formatScheduledDate(selectedDate)} · {timeSlotLabel(selectedSlot)}
              </Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.successRow}>
              <Text style={styles.successLabel}>Address</Text>
              <Text style={styles.successValue}>{address}</Text>
            </View>
          </View>
          <View style={styles.statusTimeline}>
            <Text style={styles.timelineTitle}>Booking Status</Text>
            {[
              { label: 'Request Bheji', done: true, icon: '✅' },
              { label: 'Worker Accept Kare', done: false, icon: '⏳' },
              { label: 'Worker Aa Raha Hai', done: false, icon: '🚗' },
              { label: 'Kaam Mukammal', done: false, icon: '🎯' },
            ].map((s, i) => (
              <View key={i} style={styles.timelineRow}>
                <Text style={styles.timelineIcon}>{s.icon}</Text>
                <Text style={[styles.timelineLabel, s.done && { color: '#22C55E', fontWeight: '700' }]}>
                  {s.label}
                </Text>
                {s.done && <View style={styles.doneDot} />}
              </View>
            ))}
          </View>
          <TouchableOpacity
            style={[styles.doneBtn, { backgroundColor: accent }]}
            onPress={() => navigation.navigate('CustomerTabs', { screen: 'Bookings' })}>
            <Text style={styles.doneBtnText}>Bookings Mein Dekho →</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.homeBtn}
            onPress={() => navigation.navigate('CustomerTabs', { screen: 'Home' })}>
            <Text style={styles.homeBtnText}>Home Par Jao</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // Guard: if this screen is somehow reached without a worker (stale nav
  // state, deep link, etc.), bail out before rendering worker.* fields below.
  // Placed after all hooks above so Rules of Hooks are never violated.
  if (!worker) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#F7F6F2' }}>
        <Text style={{ fontSize: 16, fontWeight: '700', color: '#1C1C2E', marginBottom: 16 }}>
          ⚠️ Worker ki maloomat nahi mili
        </Text>
        <TouchableOpacity
          style={{ backgroundColor: '#F5A623', borderRadius: 12, paddingHorizontal: 24, paddingVertical: 12 }}
          onPress={() => navigation.goBack()}>
          <Text style={{ color: '#fff', fontWeight: '700' }}>← Wapas Jaen</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const totalSteps = hasPreSelection ? 3 : 4;
  const displayStep = hasPreSelection ? step - 1 : step;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.container}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: '#1C1C2E' }]}>
        <TouchableOpacity
          onPress={() => {
            if (step > initialStep) setStep(step - 1);
            else navigation.goBack();
          }}>
          <Text style={styles.backBtn}>← Wapas</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Booking Karein</Text>
        <Text style={styles.stepText}>Step {displayStep}/{totalSteps}</Text>
      </View>

      {/* Worker Card */}
      <View style={[styles.workerBanner, { backgroundColor: bg }]}>
        <View style={[styles.wAvatar, { borderColor: accent }]}>
          <Text style={styles.wAvatarText}>{worker.name?.[0]?.toUpperCase()}</Text>
        </View>
        <View>
          <Text style={styles.wName}>{worker.name}</Text>
          <Text style={[styles.wService, { color: accent }]}>
            {icon} {worker.service_type?.replace('_', ' ')}
          </Text>
          <Text style={styles.wPhone}>📞 {worker.phone}</Text>
        </View>
      </View>

      <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
        {/* STEP 1 — Service multi-select (only if not pre-selected) */}
        {step === 1 && !hasPreSelection && (
          <View style={styles.stepContent}>
            <Text style={styles.stepTitle}>Kya Kaam Hai?</Text>
            <Text style={styles.stepSub}>Ek ya zyada kaam select karein — price pehle se pata hoga</Text>

            {loadingServices ? (
              <ActivityIndicator color={accent} size="large" style={{ marginTop: 30 }} />
            ) : subServices.length === 0 ? (
              <View style={styles.emptyServices}>
                <Text style={styles.emptyServicesText}>Abhi koi service available nahi</Text>
              </View>
            ) : (
              subServices.map(s => {
                const isChecked = selectedServices.some(sel => sel.id === s.id);
                return (
                  <TouchableOpacity
                    key={s.id}
                    style={[
                      styles.serviceCard,
                      isChecked && { borderColor: accent, backgroundColor: bg },
                      s.is_general_visit && styles.generalCard,
                    ]}
                    onPress={() => toggleService(s)}>
                    <View style={[styles.checkbox, isChecked && { backgroundColor: accent, borderColor: accent }]}>
                      {isChecked && <Text style={styles.checkboxTick}>✓</Text>}
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={styles.serviceNameRow}>
                        <Text style={[
                          styles.serviceCardName,
                          isChecked && { color: accent, fontWeight: '800' },
                        ]}>
                          {s.name}
                        </Text>
                        {s.is_general_visit && (
                          <View style={styles.defaultTag}>
                            <Text style={styles.defaultTagText}>DEFAULT</Text>
                          </View>
                        )}
                      </View>
                      {s.description ? <Text style={styles.serviceCardDesc}>{s.description}</Text> : null}
                    </View>
                    <Text style={[styles.servicePrice, { color: accent }]}>Rs. {s.price}</Text>
                  </TouchableOpacity>
                );
              })
            )}

            {selectedServices.length > 0 && (
              <View style={styles.runningTotal}>
                <Text style={styles.runningTotalLabel}>{selectedServices.length} kaam select kiye</Text>
                <Text style={[styles.runningTotalPrice, { color: accent }]}>Rs. {totalPrice}</Text>
              </View>
            )}

            <TouchableOpacity
              style={[styles.nextBtn, { backgroundColor: accent }, selectedServices.length === 0 && styles.btnDisabled]}
              onPress={() => selectedServices.length > 0 && setStep(2)}
              disabled={selectedServices.length === 0}>
              <Text style={styles.nextBtnText}>Aage Barhen →</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* STEP 2 — Date + Time Slot (NEW) */}
        {step === 2 && (
          <View style={styles.stepContent}>
            <Text style={styles.stepTitle}>Kab Aana Hai?</Text>
            <Text style={styles.stepSub}>Date aur time slot select karein</Text>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.dateScroller}>
              {next7Days.map(d => {
                const isSelected = selectedDate === d.iso;
                return (
                  <TouchableOpacity
                    key={d.iso}
                    style={[styles.dateChip, isSelected && { backgroundColor: accent, borderColor: accent }]}
                    onPress={() => setSelectedDate(d.iso)}>
                    <Text style={[styles.dateChipText, isSelected && styles.dateChipTextActive]}>
                      {d.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <Text style={styles.slotSectionLabel}>Time Slot</Text>
            {TIME_SLOTS.map(slot => {
              const isSelected = selectedSlot === slot.key;
              return (
                <TouchableOpacity
                  key={slot.key}
                  style={[styles.slotCard, isSelected && { borderColor: accent, backgroundColor: bg }]}
                  onPress={() => setSelectedSlot(slot.key)}>
                  <Text style={styles.slotIcon}>{slot.icon}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.slotLabel, isSelected && { color: accent, fontWeight: '800' }]}>
                      {slot.label}
                    </Text>
                    <Text style={styles.slotRange}>{slot.range}</Text>
                  </View>
                  {isSelected && (
                    <View style={[styles.slotCheck, { backgroundColor: accent }]}>
                      <Text style={styles.slotCheckText}>✓</Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}

            <TouchableOpacity
              style={[
                styles.nextBtn,
                { backgroundColor: accent },
                (!selectedDate || !selectedSlot) && styles.btnDisabled,
              ]}
              onPress={() => selectedDate && selectedSlot && setStep(3)}
              disabled={!selectedDate || !selectedSlot}>
              <Text style={styles.nextBtnText}>Aage Barhen →</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* STEP 3 — Address (was step 2) */}
        {step === 3 && (
          <View style={styles.stepContent}>
            <Text style={styles.stepTitle}>Apna Address?</Text>
            <Text style={styles.stepSub}>Worker kahan aaye — seedha likhein</Text>

            <View style={styles.summaryCard}>
              <Text style={styles.summaryTitle}>Selected Services:</Text>
              <Text style={styles.summaryNames}>{icon} {combinedName}</Text>
              <View style={styles.summaryRowFlex}>
                <Text style={styles.summaryRow}>{selectedServices.length} kaam</Text>
                <Text style={[styles.summaryPrice, { color: accent }]}>Rs. {totalPrice}</Text>
              </View>
              <View style={styles.summaryRowFlex}>
                <Text style={styles.summaryRow}>📅 {formatScheduledDate(selectedDate)}</Text>
                <Text style={styles.summaryRow}>{timeSlotLabel(selectedSlot)}</Text>
              </View>
            </View>

            <TextInput
              style={[styles.input, styles.addressInput]}
              placeholder="Ghar/dukaan ka address, gali, mohalla..."
              value={address}
              onChangeText={setAddress}
              placeholderTextColor="#A09DB0"
              multiline
              numberOfLines={3}
              autoFocus
            />

            <TouchableOpacity
              style={[styles.nextBtn, { backgroundColor: accent }, !address.trim() && styles.btnDisabled]}
              onPress={() => address.trim() && setStep(4)}
              disabled={!address.trim()}>
              <Text style={styles.nextBtnText}>Review Karein →</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* STEP 4 — Confirm (was step 3) */}
        {step === 4 && (
          <View style={styles.stepContent}>
            <Text style={styles.stepTitle}>Confirm Karein</Text>
            <Text style={styles.stepSub}>Sab theek hai? Booking confirm karein</Text>
            <View style={styles.confirmCard}>
              <View style={styles.confirmRow}>
                <Text style={styles.confirmLabel}>👷 Worker</Text>
                <Text style={styles.confirmValue}>{worker.name}</Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.confirmRow}>
                <Text style={styles.confirmLabel}>🔧 Services</Text>
                <Text style={styles.confirmValue}>{combinedName}</Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.confirmRow}>
                <Text style={styles.confirmLabel}>📅 Date &amp; Time</Text>
                <Text style={styles.confirmValue}>
                  {formatScheduledDate(selectedDate)}{'\n'}{timeSlotLabel(selectedSlot)}
                </Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.confirmRow}>
                <Text style={styles.confirmLabel}>📍 Address</Text>
                <Text style={styles.confirmValue}>{address}</Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.confirmRow}>
                <Text style={styles.confirmLabel}>📞 Phone</Text>
                <Text style={styles.confirmValue}>{worker.phone}</Text>
              </View>
              <View style={styles.divider} />
              <View style={[styles.confirmRow, { backgroundColor: bg }]}>
                <Text style={[styles.confirmLabel, { fontWeight: '800', color: '#1C1C2E' }]}>
                  💰 Total Price
                </Text>
                <Text style={[styles.confirmValue, { color: accent, fontSize: 16 }]}>
                  Rs. {totalPrice}
                </Text>
              </View>
            </View>

            {minJobValue > 0 && totalPrice < minJobValue && (
              <View style={styles.warningCard}>
                <Text style={styles.warningText}>
                  ⚠️ Is booking ki minimum value Rs. {minJobValue} hai — yeh booking block ho sakti hai.
                </Text>
              </View>
            )}

            <View style={styles.noteCard}>
              <Text style={styles.noteText}>
                ℹ️ Yeh price estimate hai. Agar kaam zyada complex nikla toh worker se baat karein.
              </Text>
            </View>
            <TouchableOpacity
              style={[styles.nextBtn, { backgroundColor: accent }]}
              onPress={confirmBooking}
              disabled={loading}>
              {loading
                ? <ActivityIndicator color="#fff" />
                : <Text style={styles.nextBtnText}>✅ Booking Confirm Karein</Text>
              }
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F6F2' },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, paddingTop: 55, paddingBottom: 14,
  },
  backBtn: { color: '#F5A623', fontSize: 14, fontWeight: '600' },
  headerTitle: { color: '#fff', fontSize: 17, fontWeight: '800' },
  stepText: { color: 'rgba(255,255,255,0.4)', fontSize: 12 },
  workerBanner: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
  wAvatar: {
    width: 50, height: 50, borderRadius: 14, backgroundColor: '#fff',
    alignItems: 'center', justifyContent: 'center', borderWidth: 2,
  },
  wAvatarText: { fontSize: 22, fontWeight: '800', color: '#1C1C2E' },
  wName: { fontSize: 16, fontWeight: '800', color: '#1C1C2E' },
  wService: { fontSize: 13, fontWeight: '700', marginTop: 2 },
  wPhone: { fontSize: 11, color: '#6B6980', marginTop: 1 },
  body: { flex: 1, padding: 16 },
  stepContent: { paddingBottom: 40 },
  stepTitle: { fontSize: 22, fontWeight: '800', color: '#1C1C2E', marginBottom: 6 },
  stepSub: { fontSize: 13, color: '#6B6980', marginBottom: 20 },
  serviceCard: {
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
  generalCard: { borderStyle: 'dashed' },
  serviceNameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  serviceCardName: { fontSize: 14, fontWeight: '700', color: '#1C1C2E' },
  serviceCardDesc: { fontSize: 11, color: '#A09DB0', marginTop: 3 },
  defaultTag: { backgroundColor: '#FEF3DC', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 },
  defaultTagText: { fontSize: 8, fontWeight: '800', color: '#D4851A' },
  servicePrice: { fontSize: 15, fontWeight: '800' },
  emptyServices: { padding: 30, alignItems: 'center' },
  emptyServicesText: { color: '#A09DB0', fontSize: 13 },
  runningTotal: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: '#fff', borderRadius: 12, padding: 14, marginTop: 6, marginBottom: 6,
    borderWidth: 1, borderColor: '#EEECEA',
  },
  runningTotalLabel: { fontSize: 12, color: '#6B6980', fontWeight: '600' },
  runningTotalPrice: { fontSize: 16, fontWeight: '800' },
  input: {
    backgroundColor: '#fff', borderRadius: 14, padding: 14,
    fontSize: 14, color: '#1C1C2E', borderWidth: 1, borderColor: '#EEECEA',
    marginTop: 10, marginBottom: 10,
  },
  addressInput: { minHeight: 90, textAlignVertical: 'top' },
  dateScroller: { marginBottom: 18 },
  dateChip: {
    backgroundColor: '#fff', borderRadius: 12, paddingVertical: 10, paddingHorizontal: 16,
    marginRight: 8, borderWidth: 1.5, borderColor: '#EEECEA', alignItems: 'center', minWidth: 64,
  },
  dateChipText: { fontSize: 13, fontWeight: '700', color: '#1C1C2E' },
  dateChipTextActive: { color: '#fff' },
  slotSectionLabel: { fontSize: 12, fontWeight: '700', color: '#6B6980', marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.4 },
  slotCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#fff', borderRadius: 14, padding: 16, marginBottom: 10,
    borderWidth: 2, borderColor: '#EEECEA',
  },
  slotIcon: { fontSize: 26 },
  slotLabel: { fontSize: 15, fontWeight: '700', color: '#1C1C2E' },
  slotRange: { fontSize: 12, color: '#A09DB0', marginTop: 2 },
  slotCheck: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  slotCheckText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  summaryCard: { backgroundColor: '#FEF3DC', borderRadius: 12, padding: 14, marginBottom: 16 },
  summaryTitle: { fontSize: 11, fontWeight: '700', color: '#D4851A', marginBottom: 6, textTransform: 'uppercase' },
  summaryNames: { fontSize: 13, color: '#1C1C2E', fontWeight: '700', marginBottom: 6 },
  summaryRowFlex: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  summaryRow: { fontSize: 13, color: '#1C1C2E', fontWeight: '600', flex: 1 },
  summaryPrice: { fontSize: 14, fontWeight: '800' },
  confirmCard: {
    backgroundColor: '#fff', borderRadius: 16, overflow: 'hidden', marginBottom: 14,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 2,
  },
  confirmRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', padding: 14 },
  confirmLabel: { fontSize: 13, color: '#6B6980', flex: 1 },
  confirmValue: { fontSize: 13, fontWeight: '700', color: '#1C1C2E', flex: 2, textAlign: 'right' },
  divider: { height: 1, backgroundColor: '#F0EEE8', marginHorizontal: 14 },
  warningCard: {
    backgroundColor: '#FEF9C3', borderRadius: 12, padding: 12, marginBottom: 12,
    borderWidth: 1, borderColor: '#FDE047',
  },
  warningText: { fontSize: 12, color: '#92400E', lineHeight: 18 },
  noteCard: {
    backgroundColor: '#EFF6FF', borderRadius: 12, padding: 12, marginBottom: 16,
    borderWidth: 1, borderColor: '#BFDBFE',
  },
  noteText: { fontSize: 12, color: '#3B82F6', lineHeight: 18 },
  nextBtn: { borderRadius: 14, padding: 16, alignItems: 'center', marginTop: 8 },
  nextBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  btnDisabled: { opacity: 0.4 },
  successContainer: { flex: 1, backgroundColor: '#1C1C2E', justifyContent: 'center', padding: 20 },
  successCard: { backgroundColor: '#fff', borderRadius: 24, padding: 24 },
  successEmoji: { fontSize: 52, textAlign: 'center', marginBottom: 12 },
  successTitle: { fontSize: 24, fontWeight: '800', color: '#1C1C2E', textAlign: 'center', marginBottom: 8 },
  successDesc: { fontSize: 14, color: '#6B6980', textAlign: 'center', lineHeight: 22, marginBottom: 20 },
  successInfo: { backgroundColor: '#F7F6F2', borderRadius: 14, overflow: 'hidden', marginBottom: 16 },
  successRow: { flexDirection: 'row', justifyContent: 'space-between', padding: 12 },
  successLabel: { fontSize: 12, color: '#6B6980' },
  successValue: { fontSize: 12, fontWeight: '700', color: '#1C1C2E', textAlign: 'right', flex: 1, marginLeft: 8 },
  statusTimeline: { backgroundColor: '#F7F6F2', borderRadius: 14, padding: 14, marginBottom: 16 },
  timelineTitle: { fontSize: 11, fontWeight: '700', color: '#6B6980', textTransform: 'uppercase', marginBottom: 10 },
  timelineRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  timelineIcon: { fontSize: 16, width: 24 },
  timelineLabel: { fontSize: 13, color: '#6B6980', flex: 1 },
  doneDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#22C55E' },
  doneBtn: { borderRadius: 14, padding: 15, alignItems: 'center', marginBottom: 10 },
  doneBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  homeBtn: { padding: 12, alignItems: 'center' },
  homeBtnText: { color: '#6B6980', fontSize: 14 },
});
