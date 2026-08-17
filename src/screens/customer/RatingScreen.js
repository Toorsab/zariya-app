import React, { useState, useEffect } from 'react';
import { View, TouchableOpacity, TextInput, Alert, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { supabase } from '../../lib/supabase';
import { fetchServices, getServiceMeta } from '../../lib/services';
import { logSupabaseError, getUserFriendlyMessage } from '../../utils/errors';
import { Text, Card, Button, Icon } from '../../components/ui';
import OfflineBanner from '../../components/OfflineBanner';
import { spacing, radii } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
import { useScreenTracking } from '../../hooks/useScreenTracking';
export default function RatingScreen({
  route,
  navigation
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  const {
    booking,
    workerName,
    serviceType
  } = route.params || {};
  const {
    reportLoaded
  } = useScreenTracking('Rating', {
    booking_id: booking?.id,
    service_type: serviceType
  });
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [services, setServices] = useState([]);
  useEffect(() => {
    fetchServices().then(setServices).catch(e => logSupabaseError({
      message: e?.message
    }, 'Services load karte waqt'));
  }, []);
  const {
    icon
  } = getServiceMeta(services, serviceType);
  const LABELS = ['', 'Very Bad 😞', 'Not Great 😕', 'It Was Okay 😐', 'It Was Good 😊', 'Excellent! 🌟'];
  const submitRating = async () => {
    if (rating === 0) {
      Alert.alert('Rating', 'Please select stars first');
      return;
    }
    setLoading(true);
    try {
      // BUG FIX (verified-bugs pass): this update had no guard at all —
      // could technically re-rate an already-rated booking (overwriting the
      // previous rating) or rate one that isn't actually completed. Now
      // scoped to completed + not-yet-rated bookings only, and the caller
      // is told clearly if nothing changed instead of silently "succeeding."
      const {
        data,
        error
      } = await supabase.from('bookings').update({
        rating,
        rating_comment: comment.trim(),
        rated_at: new Date().toISOString()
      }).eq('id', booking.id).eq('status', 'completed').is('rated_at', null).select('id');
      if (error) throw error;
      if (!data || data.length === 0) {
        Alert.alert('Error', 'This booking has already been rated or is not complete yet.');
        return;
      }
      setSubmitted(true);
    } catch (e) {
      Alert.alert('Error', getUserFriendlyMessage(e));
    } finally {
      setLoading(false);
    }
  };

  // BUG FIX: use navigation.navigate instead of replace to avoid crash
  const goHome = () => {
    navigation.navigate('Bookings');
  };
  const skipRating = () => {
    navigation.navigate('Bookings');
  };

  // Guard: if this screen is somehow reached without a booking (stale nav
  // state, deep link, etc.), bail out gracefully instead of crashing on
  // booking.id below.
  if (!booking) {
    return <View style={[styles.container, {
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.xxl
    }]}>
        <Icon name="alert-triangle" size="xl" color="muted" style={{
        marginBottom: spacing.md
      }} />
        <Text variant="h2" style={{
        color: colors.text.inverse,
        marginBottom: spacing.sm,
        textAlign: 'center'
      }}>
          Booking Not Found
        </Text>
        <Button onPress={() => navigation.navigate('Bookings')} style={{
        marginTop: spacing.lg
      }}>
          Go to Bookings
        </Button>
      </View>;
  }
  if (submitted) {
    return <View style={styles.container}>
        <Card style={styles.card}>
          <View style={styles.successIconWrap}>
            <Icon name="check" size="xl" color="inverse" />
          </View>
          <Text variant="h1" style={{
          textAlign: 'center',
          marginBottom: spacing.sm,
          fontSize: 26
        }}>Thank You!</Text>
          <Text variant="body" color="secondary" style={styles.successDesc}>
            Your rating helps other customers and helps the worker get better jobs.
          </Text>
          <View style={styles.starsRow}>
            {[1, 2, 3, 4, 5].map(s => <Icon key={s} name="star" size={26} color={s <= rating ? 'default' : 'muted'} />)}
          </View>
          <Button onPress={goHome}>Go to Bookings</Button>
        </Card>
      </View>;
  }
  return <KeyboardAvoidingView style={{
    flex: 1
  }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.container}>
      <OfflineBanner />
      <Card style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.emoji}>{icon}</Text>
          <Text variant="h1" style={{
            fontSize: 24,
            marginBottom: spacing.xs
          }}>How Was the Work?</Text>
          <Text variant="body" color="secondary">{workerName} completed the job</Text>
        </View>

        <View style={styles.starsWrap}>
          {[1, 2, 3, 4, 5].map(s => <TouchableOpacity key={s} onPress={() => setRating(s)} activeOpacity={0.7} hitSlop={{
            top: 6,
            bottom: 6,
            left: 6,
            right: 6
          }}>
              <Icon name="star" size={40} color={s <= rating ? 'default' : 'muted'} />
            </TouchableOpacity>)}
        </View>

        {rating > 0 && <Text variant="bodyStrong" style={{
          textAlign: 'center',
          color: colors.brand.default,
          marginBottom: spacing.lg
        }}>
            {LABELS[rating]}
          </Text>}

        <TextInput style={styles.commentInput} placeholder="Anything else you'd like to say? (optional)" value={comment} onChangeText={setComment} multiline numberOfLines={3} placeholderTextColor={colors.text.muted} textAlignVertical="top" />

        <Button onPress={submitRating} disabled={loading || rating === 0} loading={loading} style={styles.submitBtn}>
          Submit Rating
        </Button>

        <TouchableOpacity style={styles.skipBtn} onPress={skipRating}>
          <Text variant="body" color="muted">Do It Later</Text>
        </TouchableOpacity>
      </Card>
      </View>
    </KeyboardAvoidingView>;
}
const createStyles = colors => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface.dark,
    justifyContent: 'center',
    padding: spacing.xl
  },
  card: {
    borderRadius: radii.xl,
    padding: spacing.xxl
  },
  cardHeader: {
    alignItems: 'center',
    marginBottom: spacing.xxl
  },
  emoji: {
    fontSize: 48,
    marginBottom: spacing.md,
    textAlign: 'center'
  },
  successIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.semantic.success,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: spacing.md
  },
  starsWrap: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.md,
    marginBottom: spacing.md
  },
  starsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.sm,
    marginBottom: spacing.xl
  },
  commentInput: {
    backgroundColor: colors.surface.background,
    borderRadius: radii.lg,
    padding: spacing.lg,
    fontSize: 14,
    color: colors.text.primary,
    borderWidth: 1,
    borderColor: colors.surface.border,
    minHeight: 80,
    marginBottom: spacing.xl
  },
  submitBtn: {
    marginBottom: spacing.md
  },
  skipBtn: {
    alignItems: 'center',
    padding: spacing.sm + 2
  },
  successDesc: {
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: spacing.xl
  }
});