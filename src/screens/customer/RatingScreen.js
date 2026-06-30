import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  TextInput, Alert, ActivityIndicator, KeyboardAvoidingView, Platform
} from 'react-native';
import { supabase } from '../../lib/supabase';
import { fetchServices, getServiceMeta } from '../../lib/services';
import { logSupabaseError } from '../../utils/errors';

export default function RatingScreen({ route, navigation }) {
  const { booking, workerName, serviceType } = route.params || {};
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [services, setServices] = useState([]);

  useEffect(() => {
    fetchServices()
      .then(setServices)
      .catch(e => logSupabaseError({ message: e?.message }, 'Services load karte waqt'));
  }, []);

  const { icon } = getServiceMeta(services, serviceType);

  const LABELS = ['', 'Bahut Bura 😞', 'Theek Nahi 😕', 'Theek Tha 😐', 'Acha Tha 😊', 'Zabardast! 🌟'];

  const submitRating = async () => {
    if (rating === 0) { Alert.alert('Rating', 'Pehle stars select karein'); return; }
    setLoading(true);
    try {
      const { error } = await supabase.from('bookings').update({
        rating,
        rating_comment: comment.trim(),
        rated_at: new Date().toISOString(),
      }).eq('id', booking.id);
      if (error) throw error;
      setSubmitted(true);
    } catch (e) {
      Alert.alert('Error', e.message);
    } finally {
      setLoading(false);
    }
  };

  // BUG FIX: use navigation.navigate instead of replace to avoid crash
  const goHome = () => {
    navigation.navigate('CustomerTabs', { screen: 'Bookings' });
  };

  const skipRating = () => {
    navigation.navigate('CustomerTabs', { screen: 'Bookings' });
  };

  // Guard: if this screen is somehow reached without a booking (stale nav
  // state, deep link, etc.), bail out gracefully instead of crashing on
  // booking.id below.
  if (!booking) {
    return (
      <View style={[styles.container, { alignItems: 'center', justifyContent: 'center', padding: 24 }]}>
        <Text style={styles.successEmoji}>⚠️</Text>
        <Text style={styles.successTitle}>Booking Nahi Mili</Text>
        <TouchableOpacity style={styles.doneBtn} onPress={() => navigation.navigate('CustomerTabs', { screen: 'Bookings' })}>
          <Text style={styles.doneBtnText}>Bookings Par Jao →</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (submitted) {
    return (
      <View style={styles.container}>
        <View style={styles.card}>
          <Text style={styles.successEmoji}>🙏</Text>
          <Text style={styles.successTitle}>Shukriya!</Text>
          <Text style={styles.successDesc}>
            Aapki rating se doosre customers ko madad milegi aur worker ko behtar kaam milega.
          </Text>
          <View style={styles.starsRow}>
            {[1,2,3,4,5].map(s => (
              <Text key={s} style={[styles.starDisplay, s <= rating && styles.starActive]}>★</Text>
            ))}
          </View>
          <TouchableOpacity style={styles.doneBtn} onPress={goHome}>
            <Text style={styles.doneBtnText}>Bookings Par Jao →</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.container}>
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.icon}>{icon}</Text>
          <Text style={styles.title}>Kaam Kaisa Raha?</Text>
          <Text style={styles.workerName}>{workerName} ne kaam kiya</Text>
        </View>

        <View style={styles.starsWrap}>
          {[1,2,3,4,5].map(s => (
            <TouchableOpacity key={s} onPress={() => setRating(s)} activeOpacity={0.7}>
              <Text style={[styles.star, s <= rating && styles.starActive]}>★</Text>
            </TouchableOpacity>
          ))}
        </View>

        {rating > 0 && (
          <Text style={styles.ratingLabel}>{LABELS[rating]}</Text>
        )}

        <TextInput
          style={styles.commentInput}
          placeholder="Kuch aur kehna chahte hain? (optional)"
          value={comment}
          onChangeText={setComment}
          multiline
          numberOfLines={3}
          placeholderTextColor="#A09DB0"
          textAlignVertical="top"
        />

        <TouchableOpacity
          style={[styles.submitBtn, rating === 0 && styles.submitBtnDisabled]}
          onPress={submitRating}
          disabled={loading || rating === 0}>
          {loading
            ? <ActivityIndicator color="#fff" />
            : <Text style={styles.submitBtnText}>⭐ Rating Submit Karein</Text>
          }
        </TouchableOpacity>

        <TouchableOpacity style={styles.skipBtn} onPress={skipRating}>
          <Text style={styles.skipText}>Baad Mein Karein</Text>
        </TouchableOpacity>
      </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1C1C2E', justifyContent: 'center', padding: 20 },
  card: { backgroundColor: '#fff', borderRadius: 24, padding: 28 },
  cardHeader: { alignItems: 'center', marginBottom: 24 },
  icon: { fontSize: 48, marginBottom: 12 },
  title: { fontSize: 24, fontWeight: '800', color: '#1C1C2E', marginBottom: 6 },
  workerName: { fontSize: 14, color: '#6B6980' },
  starsWrap: { flexDirection: 'row', justifyContent: 'center', gap: 12, marginBottom: 12 },
  star: { fontSize: 44, color: '#E5E7EB' },
  starActive: { color: '#F5A623' },
  starsRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 20 },
  starDisplay: { fontSize: 32, color: '#E5E7EB' },
  ratingLabel: { textAlign: 'center', fontSize: 15, fontWeight: '700', color: '#F5A623', marginBottom: 16 },
  commentInput: {
    backgroundColor: '#F7F6F2', borderRadius: 14, padding: 14,
    fontSize: 14, color: '#1C1C2E', borderWidth: 1, borderColor: '#EEECEA',
    minHeight: 80, marginBottom: 20,
  },
  submitBtn: { backgroundColor: '#F5A623', borderRadius: 14, padding: 16, alignItems: 'center', marginBottom: 12 },
  submitBtnDisabled: { opacity: 0.4 },
  submitBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  skipBtn: { alignItems: 'center', padding: 10 },
  skipText: { color: '#A09DB0', fontSize: 14 },
  successEmoji: { fontSize: 56, textAlign: 'center', marginBottom: 16 },
  successTitle: { fontSize: 26, fontWeight: '800', color: '#1C1C2E', marginBottom: 8, textAlign: 'center' },
  successDesc: { fontSize: 14, color: '#6B6980', textAlign: 'center', lineHeight: 22, marginBottom: 20 },
  doneBtn: { backgroundColor: '#F5A623', borderRadius: 14, padding: 15, alignItems: 'center', width: '100%' },
  doneBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
});
