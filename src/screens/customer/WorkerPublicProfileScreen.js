import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  ActivityIndicator, Alert
} from 'react-native';
import { supabase } from '../../lib/supabase';
import { handleSupabaseError } from '../../utils/errors';
import { fetchServices, getServiceMeta } from '../../lib/services';

function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

export default function WorkerPublicProfileScreen({ route, navigation }) {
  const { worker: initialWorker } = route.params;
  const [worker, setWorker] = useState(initialWorker);
  const [reviews, setReviews] = useState([]);
  const [jobCount, setJobCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [services, setServices] = useState([]);

  useEffect(() => {
    fetchServices().then(setServices);
    loadFullProfile();
  }, []);

  const loadFullProfile = async () => {
    // Fetch full profile
    const { data: profileData, error: profErr } = await supabase
      .from('profiles')
      .select('id, name, service_type, is_verified, is_available, avg_rating, bio, skills, courses, working_hours, city, created_at, profile_photo_url')
      .eq('id', initialWorker.id)
      .single();
    if (!profErr && profileData) setWorker(profileData);

    // Fetch reviews
    const { data: reviewData } = await supabase
      .from('bookings')
      .select('rating, rating_comment, rated_at')
      .eq('worker_id', initialWorker.id)
      .not('rating', 'is', null)
      .order('rated_at', { ascending: false });
    setReviews(reviewData || []);

    // Fetch completed job count
    const { count } = await supabase
      .from('bookings')
      .select('id', { count: 'exact', head: true })
      .eq('worker_id', initialWorker.id)
      .eq('status', 'completed');
    setJobCount(count || 0);

    setLoading(false);
  };

  const meta = getServiceMeta(services, worker?.service_type);
  const avgRating = reviews.length > 0
    ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)
    : null;

  const bookWorker = () => {
    if (!worker?.is_available) {
      Alert.alert('Offline', 'Yeh worker abhi offline hai.');
      return;
    }
    navigation.navigate('Booking', { worker });
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: meta.color || '#F7F6F2' }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backBtnText}>← Wapas</Text>
        </TouchableOpacity>
        <View style={styles.avatarWrap}>
          <View style={[styles.avatar, { borderColor: meta.accent }]}>
            <Text style={styles.avatarText}>{worker?.name?.[0]?.toUpperCase()}</Text>
          </View>
          {worker?.is_available && <View style={styles.onlineDot} />}
        </View>
        <Text style={styles.workerName}>{worker?.name}</Text>
        <View style={[styles.tradeBadge, { backgroundColor: meta.accent }]}>
          <Text style={styles.tradeText}>{meta.icon} {worker?.service_type?.replace(/_/g, ' ')}</Text>
        </View>
        {worker?.is_verified && (
          <View style={styles.verifiedBadge}>
            <Text style={styles.verifiedText}>✓ Verified Worker</Text>
          </View>
        )}
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 120 }}>
        {loading ? (
          <ActivityIndicator color="#F5A623" size="large" style={{ marginTop: 40 }} />
        ) : (
          <>
            {/* Stats row */}
            <View style={styles.statsRow}>
              <View style={styles.statCard}>
                <Text style={styles.statNum}>{jobCount}</Text>
                <Text style={styles.statLabel}>Jobs Done</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={[styles.statNum, { color: '#F5A623' }]}>
                  {avgRating ? `⭐ ${avgRating}` : '—'}
                </Text>
                <Text style={styles.statLabel}>Rating</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={[styles.statNum, { color: worker?.is_available ? '#22C55E' : '#A09DB0' }]}>
                  {worker?.is_available ? 'Online' : 'Offline'}
                </Text>
                <Text style={styles.statLabel}>Status</Text>
              </View>
            </View>

            {/* Contact info */}
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>Contact</Text>
              <View style={styles.infoCard}>
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>📞 Phone</Text>
                  <Text style={styles.infoValue}>{worker?.phone || '—'}</Text>
                </View>
                {worker?.city && <>
                  <View style={styles.divider} />
                  <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>📍 Shehar</Text>
                    <Text style={styles.infoValue}>{worker.city}</Text>
                  </View>
                </>}
              </View>
            </View>

            {/* Working Hours */}
            {worker?.working_hours && (
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>Kaam ke Gante</Text>
                <View style={styles.infoCard}>
                  {[
                    { key: 'morning',   icon: '🌅', label: 'Subah',   hours: '8am–12pm'  },
                    { key: 'afternoon', icon: '☀️', label: 'Dopahar', hours: '12pm–5pm'  },
                    { key: 'evening',   icon: '🌙', label: 'Shaam',   hours: '5pm–9pm'   },
                  ].map((slot, i, arr) => (
                    <View key={slot.key}>
                      <View style={styles.hoursRow}>
                        <Text style={styles.hoursIcon}>{slot.icon}</Text>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.hoursLabel}>{slot.label}</Text>
                          <Text style={styles.hoursTime}>{slot.hours}</Text>
                        </View>
                        <View style={[
                          styles.availDot2,
                          { backgroundColor: worker.working_hours[slot.key] ? '#22C55E' : '#D1D0D8' }
                        ]} />
                        <Text style={[styles.availText2, { color: worker.working_hours[slot.key] ? '#22C55E' : '#A09DB0' }]}>
                          {worker.working_hours[slot.key] ? 'Available' : 'Nahi'}
                        </Text>
                      </View>
                      {i < arr.length - 1 && <View style={styles.divider} />}
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Bio */}
            {!!worker?.bio && (
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>Bio</Text>
                <View style={styles.bioCard}>
                  <Text style={styles.bioText}>{worker.bio}</Text>
                </View>
              </View>
            )}

            {/* Skills */}
            {Array.isArray(worker?.skills) && worker.skills.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>Skills</Text>
                <View style={styles.skillsWrap}>
                  {worker.skills.map((s, i) => (
                    <View key={i} style={[styles.skillChip, { borderColor: meta.accent }]}>
                      <Text style={[styles.skillChipText, { color: meta.accent }]}>{s}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Reviews */}
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>Reviews ({reviews.length})</Text>
              {reviews.length === 0 ? (
                <View style={styles.emptyReviews}>
                  <Text style={styles.emptyReviewsText}>Abhi koi review nahi</Text>
                </View>
              ) : (
                reviews.map((r, i) => (
                  <View key={i} style={styles.reviewCard}>
                    <Text style={styles.reviewStars}>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</Text>
                    <Text style={styles.reviewComment}>
                      {r.rating_comment?.trim() || 'Koi comment nahi'}
                    </Text>
                    <Text style={styles.reviewDate}>{formatDate(r.rated_at)}</Text>
                  </View>
                ))
              )}
            </View>
          </>
        )}
      </ScrollView>

      {/* Book button */}
      <View style={styles.bookBar}>
        <TouchableOpacity
          style={[styles.bookBtn, { backgroundColor: meta.accent }, !worker?.is_available && styles.bookBtnOff]}
          onPress={bookWorker}>
          <Text style={styles.bookBtnText}>
            {worker?.is_available ? `Book ${worker?.name?.split(' ')[0]} →` : '⚫ Offline Hai'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F6F2' },
  header: { paddingTop: 55, paddingBottom: 24, alignItems: 'center', paddingHorizontal: 20 },
  backBtn: { position: 'absolute', top: 58, left: 16, zIndex: 10 },
  backBtnText: { color: '#1C1C2E', fontWeight: '700', fontSize: 14 },
  avatarWrap: { position: 'relative', marginBottom: 12 },
  avatar: {
    width: 80, height: 80, borderRadius: 24, backgroundColor: '#1C1C2E',
    alignItems: 'center', justifyContent: 'center', borderWidth: 3,
  },
  avatarText: { color: '#fff', fontSize: 34, fontWeight: '800' },
  onlineDot: {
    position: 'absolute', bottom: -2, right: -2,
    width: 18, height: 18, borderRadius: 9, backgroundColor: '#22C55E',
    borderWidth: 2, borderColor: '#fff',
  },
  workerName: { fontSize: 22, fontWeight: '800', color: '#1C1C2E', marginBottom: 8 },
  tradeBadge: { borderRadius: 20, paddingHorizontal: 14, paddingVertical: 5, marginBottom: 8 },
  tradeText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  verifiedBadge: { backgroundColor: '#DCFCE7', borderRadius: 20, paddingHorizontal: 12, paddingVertical: 4 },
  verifiedText: { color: '#16A34A', fontWeight: '700', fontSize: 12 },
  statsRow: { flexDirection: 'row', gap: 10, padding: 16 },
  statCard: {
    flex: 1, backgroundColor: '#fff', borderRadius: 14, padding: 14, alignItems: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 1,
  },
  statNum: { fontSize: 18, fontWeight: '800', color: '#1C1C2E', marginBottom: 3 },
  statLabel: { fontSize: 11, color: '#A09DB0', fontWeight: '600' },
  section: { paddingHorizontal: 16, marginBottom: 14 },
  sectionLabel: { fontSize: 11, fontWeight: '700', color: '#6B6980', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 },
  infoCard: {
    backgroundColor: '#fff', borderRadius: 14, overflow: 'hidden',
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 1,
  },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14 },
  infoLabel: { fontSize: 13, color: '#6B6980' },
  infoValue: { fontSize: 13, fontWeight: '700', color: '#1C1C2E' },
  divider: { height: 1, backgroundColor: '#F0EEE8', marginHorizontal: 14 },
  hoursRow: { flexDirection: 'row', alignItems: 'center', padding: 12, gap: 10 },
  hoursIcon: { fontSize: 18, width: 26 },
  hoursLabel: { fontSize: 13, fontWeight: '700', color: '#1C1C2E' },
  hoursTime: { fontSize: 11, color: '#A09DB0', marginTop: 1 },
  availDot2: { width: 8, height: 8, borderRadius: 4 },
  availText2: { fontSize: 11, fontWeight: '600' },
  bioCard: {
    backgroundColor: '#fff', borderRadius: 14, padding: 14,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 1,
  },
  bioText: { fontSize: 13, color: '#4B4960', lineHeight: 20 },
  skillsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  skillChip: { borderRadius: 20, borderWidth: 1.5, paddingHorizontal: 12, paddingVertical: 5 },
  skillChipText: { fontSize: 12, fontWeight: '600' },
  emptyReviews: { backgroundColor: '#fff', borderRadius: 14, padding: 20, alignItems: 'center' },
  emptyReviewsText: { color: '#A09DB0', fontSize: 13 },
  reviewCard: {
    backgroundColor: '#fff', borderRadius: 14, padding: 14, marginBottom: 8,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 4, elevation: 1,
  },
  reviewStars: { color: '#F5A623', fontSize: 15, marginBottom: 5 },
  reviewComment: { fontSize: 13, color: '#4B4960', lineHeight: 19, marginBottom: 5 },
  reviewDate: { fontSize: 11, color: '#A09DB0' },
  bookBar: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: '#fff', padding: 16, paddingBottom: 28,
    borderTopWidth: 1, borderTopColor: '#EEECEA',
    shadowColor: '#000', shadowOffset: { width: 0, height: -2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 6,
  },
  bookBtn: { borderRadius: 16, padding: 16, alignItems: 'center' },
  bookBtnOff: { backgroundColor: '#D1D0D8' },
  bookBtnText: { color: '#fff', fontWeight: '800', fontSize: 16 },
});
