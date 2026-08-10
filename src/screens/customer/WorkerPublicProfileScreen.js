import React, { useState, useEffect, useCallback } from 'react';
import {
  View, StyleSheet, ScrollView, TouchableOpacity, Alert
} from 'react-native';
import { supabase } from '../../lib/supabase';
import { logSupabaseError } from '../../utils/errors';
import { fetchServices, getServiceMeta } from '../../lib/services';
import { Text, Card, Badge, LoadingState, ErrorState, EmptyState, Icon, Avatar } from '../../components/ui';
import OfflineBanner from '../../components/OfflineBanner';
import { colors, spacing, radii, elevation } from '../../theme/tokens';
import { useScreenTracking } from '../../hooks/useScreenTracking';

function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

export default function WorkerPublicProfileScreen({ route, navigation }) {
  const { worker: initialWorker, selectedSubServices, startAtStep } = route.params || {};
  const { reportLoaded } = useScreenTracking('WorkerPublicProfile', { worker_id: initialWorker?.id });
  const [worker, setWorker] = useState(initialWorker);
  const [reviews, setReviews] = useState([]);
  const [jobCount, setJobCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [services, setServices] = useState([]);

  const loadFullProfile = useCallback(async () => {
    if (!initialWorker?.id) return;
    setError(null);
    try {
      // Fetch full profile
      const { data: profileData, error: profErr } = await supabase
        .from('profiles')
        .select('id, name, service_type, is_verified, is_available, avg_rating, bio, skills, courses, working_hours, city, created_at, profile_photo_url')
        .eq('id', initialWorker.id)
        .single();
      if (!profErr && profileData) setWorker(profileData);
      if (profErr) logSupabaseError(profErr, 'Worker profile load karte waqt');

      // Fetch reviews
      const { data: reviewData, error: reviewErr } = await supabase
        .from('bookings')
        .select('rating, rating_comment, rated_at')
        .eq('worker_id', initialWorker.id)
        .not('rating', 'is', null)
        .order('rated_at', { ascending: false });
      if (reviewErr) logSupabaseError(reviewErr, 'Reviews load karte waqt');
      setReviews(reviewData || []);

      // Fetch completed job count
      const { count, error: countErr } = await supabase
        .from('bookings')
        .select('id', { count: 'exact', head: true })
        .eq('worker_id', initialWorker.id)
        .eq('status', 'completed');
      if (countErr) logSupabaseError(countErr, 'Job count load karte waqt');
      setJobCount(count || 0);

      // UX FIX: profile fetch failing is the only failure that leaves the
      // detail sections with nothing to show — surface that inline so the
      // user gets a retry instead of a permanently-empty scroll area.
      // (initialWorker still keeps the header above populated either way.)
      if (profErr && !profileData) {
        setError('Worker ki tafseel load nahi ho saki. Internet check karein.');
      }
    } catch (e) {
      logSupabaseError({ message: e?.message }, 'Worker profile load karte waqt');
      setError('Worker ki tafseel load nahi ho saki. Internet check karein.');
    } finally {
      setLoading(false);
    }
  }, [initialWorker?.id]);

  useEffect(() => {
    if (!initialWorker?.id) {
      Alert.alert('Error', 'Worker ki tafseel nahi mili.');
      navigation.goBack();
      return;
    }
    fetchServices().then(setServices);
    loadFullProfile();
  }, [loadFullProfile, initialWorker?.id, navigation]);

  const meta = getServiceMeta(services, worker?.service_type);
  const avgRating = reviews.length > 0
    ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)
    : null;

  const bookWorker = () => {
    if (!worker?.is_available) {
      Alert.alert('Offline', 'Yeh worker abhi offline hai.');
      return;
    }
    navigation.navigate('Booking', { worker, preSelectedSubServices: selectedSubServices, startAtStep });
  };

  return (
    <View style={styles.container}>
      <OfflineBanner />
      {/* Header */}
      <View style={[styles.header, { backgroundColor: meta.color || colors.surface.background }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Icon name="chevron-left" size="md" color="primary" />
        </TouchableOpacity>
        <View style={styles.avatarWrap}>
          <Avatar uri={worker?.profile_photo_url} name={worker?.name} size={80} style={{ borderWidth: 3, borderColor: meta.accent }} />
          {worker?.is_available && <View style={styles.onlineDot} />}
        </View>
        <Text variant="h2" style={styles.workerName}>{worker?.name}</Text>
        <View style={[styles.tradeBadge, { backgroundColor: meta.accent }]}>
          <Text style={{ color: colors.text.inverse, fontWeight: '700', fontSize: 13 }}>
            {meta.icon} {worker?.service_type?.replace(/_/g, ' ')}
          </Text>
        </View>
        {worker?.is_verified && (
          <View style={{ marginTop: spacing.sm }}>
            <Badge variant="success">Verified Worker</Badge>
          </View>
        )}
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 120 }}>
        {loading ? (
          <LoadingState fullScreen={false} message="Tafseel load ho rahi hai..." />
        ) : error ? (
          <ErrorState fullScreen={false} message={error} onRetry={() => { setLoading(true); loadFullProfile(); }} />
        ) : (
          <>
            {/* Stats row */}
            <View style={styles.statsRow}>
              <Card style={styles.statCard}>
                <Text variant="h3">{jobCount}</Text>
                <Text variant="caption" color="muted">Jobs Done</Text>
              </Card>
              <Card style={styles.statCard}>
                <Text variant="h3" style={{ color: colors.brand.default }}>
                  {avgRating || '—'}
                </Text>
                <View style={styles.inlineCenterRow}>
                  {avgRating && <Icon name="star" size="xs" color="default" />}
                  <Text variant="caption" color="muted"> Rating</Text>
                </View>
              </Card>
              <Card style={styles.statCard}>
                <Text variant="h3" style={{ color: worker?.is_available ? colors.semantic.success : colors.text.muted, fontSize: 16 }}>
                  {worker?.is_available ? 'Online' : 'Offline'}
                </Text>
                <Text variant="caption" color="muted">Status</Text>
              </Card>
            </View>

            {/* Contact info */}
            <View style={styles.section}>
              <Text variant="label" style={styles.sectionLabel}>Contact</Text>
              <Card style={styles.infoCard}>
                <View style={styles.infoRow}>
                  <View style={styles.inlineRow}>
                    <Icon name="message-circle" size="xs" color="secondary" />
                    <Text variant="caption" color="secondary"> Rabta</Text>
                  </View>
                  <Text variant="bodyStrong">Booking ke baad chat / call</Text>
                </View>
                {worker?.city && <>
                  <View style={styles.divider} />
                  <View style={styles.infoRow}>
                    <View style={styles.inlineRow}>
                      <Icon name="map-pin" size="xs" color="secondary" />
                      <Text variant="caption" color="secondary"> Shehar</Text>
                    </View>
                    <Text variant="bodyStrong">{worker.city}</Text>
                  </View>
                </>}
              </Card>
            </View>

            {/* Working Hours */}
            {worker?.working_hours && (
              <View style={styles.section}>
                <Text variant="label" style={styles.sectionLabel}>Kaam ke Gante</Text>
                <Card style={styles.infoCard}>
                  {[
                    { key: 'morning',   icon: 'sunrise', label: 'Subah',   hours: '8am–12pm'  },
                    { key: 'afternoon', icon: 'sun',     label: 'Dopahar', hours: '12pm–5pm'  },
                    { key: 'evening',   icon: 'moon',    label: 'Shaam',   hours: '5pm–9pm'   },
                  ].map((slot, i, arr) => (
                    <View key={slot.key}>
                      <View style={styles.hoursRow}>
                        <Icon name={slot.icon} size="sm" color="muted" style={styles.hoursIcon} />
                        <View style={{ flex: 1 }}>
                          <Text variant="bodyStrong">{slot.label}</Text>
                          <Text variant="caption" color="muted">{slot.hours}</Text>
                        </View>
                        <View style={[
                          styles.availDot2,
                          { backgroundColor: worker.working_hours[slot.key] ? colors.semantic.success : colors.surface.border }
                        ]} />
                        <Text variant="caption" style={{ fontWeight: '600', color: worker.working_hours[slot.key] ? colors.semantic.success : colors.text.muted }}>
                          {worker.working_hours[slot.key] ? 'Available' : 'Nahi'}
                        </Text>
                      </View>
                      {i < arr.length - 1 && <View style={styles.divider} />}
                    </View>
                  ))}
                </Card>
              </View>
            )}

            {/* Bio */}
            {!!worker?.bio && (
              <View style={styles.section}>
                <Text variant="label" style={styles.sectionLabel}>Bio</Text>
                <Card style={styles.bioCard}>
                  <Text variant="body" color="secondary" style={{ lineHeight: 20 }}>{worker.bio}</Text>
                </Card>
              </View>
            )}

            {/* Skills */}
            {Array.isArray(worker?.skills) && worker.skills.length > 0 && (
              <View style={styles.section}>
                <Text variant="label" style={styles.sectionLabel}>Skills</Text>
                <View style={styles.skillsWrap}>
                  {worker.skills.map((s, i) => (
                    <View key={i} style={[styles.skillChip, { borderColor: meta.accent }]}>
                      <Text variant="caption" style={{ fontWeight: '600', color: meta.accent }}>{s}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Reviews */}
            <View style={styles.section}>
              <Text variant="label" style={styles.sectionLabel}>Reviews ({reviews.length})</Text>
              {reviews.length === 0 ? (
                <EmptyState fullScreen={false} icon="star" title="Abhi koi review nahi" />
              ) : (
                reviews.map((r, i) => (
                  <Card key={i} style={styles.reviewCard}>
                    <View style={styles.reviewStarsRow}>
                      {Array.from({ length: 5 }).map((_, idx) => (
                        <Icon key={idx} name="star" size="xs" color={idx < r.rating ? 'default' : 'muted'} />
                      ))}
                    </View>
                    <Text variant="body" color="secondary" style={{ lineHeight: 19, marginBottom: 5 }}>
                      {r.rating_comment?.trim() || 'Koi comment nahi'}
                    </Text>
                    <Text variant="caption" color="muted">{formatDate(r.rated_at)}</Text>
                  </Card>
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
          {worker?.is_available ? (
            <View style={styles.bookBtnInner}>
              <Text style={{ color: colors.text.inverse, fontWeight: '800', fontSize: 16 }}>
                Book {worker?.name?.split(' ')[0]}
              </Text>
              <Icon name="arrow-right" size="sm" color="inverse" />
            </View>
          ) : (
            <View style={styles.bookBtnInner}>
              <View style={styles.offlineDot} />
              <Text style={{ color: colors.text.inverse, fontWeight: '800', fontSize: 16 }}> Offline Hai</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface.background },
  header: { paddingTop: 55, paddingBottom: spacing.xxl, alignItems: 'center', paddingHorizontal: spacing.xl },
  backBtn: { position: 'absolute', top: 58, left: spacing.lg, zIndex: 10 },
  avatarWrap: { position: 'relative', marginBottom: spacing.md },
  onlineDot: {
    position: 'absolute', bottom: -2, right: -2,
    width: 18, height: 18, borderRadius: 9, backgroundColor: colors.semantic.success,
    borderWidth: 2, borderColor: colors.surface.card,
  },
  workerName: { marginBottom: spacing.sm },
  tradeBadge: { borderRadius: radii.pill, paddingHorizontal: spacing.lg, paddingVertical: 5, marginBottom: spacing.sm },
  statsRow: { flexDirection: 'row', gap: spacing.md, padding: spacing.lg },
  statCard: { flex: 1, alignItems: 'center', padding: spacing.md },
  inlineCenterRow: { flexDirection: 'row', alignItems: 'center' },
  inlineRow: { flexDirection: 'row', alignItems: 'center' },
  section: { paddingHorizontal: spacing.lg, marginBottom: spacing.md },
  sectionLabel: { textTransform: 'uppercase', marginBottom: spacing.sm },
  infoCard: { padding: 0, overflow: 'hidden' },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: spacing.md },
  divider: { height: 1, backgroundColor: colors.surface.border, marginHorizontal: spacing.md },
  hoursRow: { flexDirection: 'row', alignItems: 'center', padding: spacing.md, gap: spacing.md },
  hoursIcon: { width: 26 },
  availDot2: { width: 8, height: 8, borderRadius: 4 },
  bioCard: {},
  skillsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  skillChip: { borderRadius: radii.pill, borderWidth: 1.5, paddingHorizontal: spacing.md, paddingVertical: 5 },
  reviewCard: { marginBottom: spacing.sm },
  reviewStarsRow: { flexDirection: 'row', marginBottom: spacing.xs, gap: 2 },
  bookBar: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: colors.surface.card, padding: spacing.lg, paddingBottom: 28,
    borderTopWidth: 1, borderTopColor: colors.surface.border,
    ...elevation.raised,
  },
  bookBtn: { borderRadius: radii.xl, padding: spacing.lg, alignItems: 'center' },
  bookBtnInner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  offlineDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.6)' },
  bookBtnOff: { backgroundColor: colors.surface.border },
});
