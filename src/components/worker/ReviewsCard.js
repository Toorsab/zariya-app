import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text, Card, LoadingState, ErrorState, Icon } from '../ui';
import { spacing, radii } from '../../theme/tokens';

// BUG FIX (reviews-preview-not-dedicated-screen): this card used to render
// the full review list inline (a "See all" toggle that expanded the whole
// page instead of navigating anywhere) — exactly the same "preview" problem
// as bio had before WorkerBioScreen. Now it's a compact entry point —
// rating summary + one-line teaser — and the full list lives on its own
// screen (WorkerReviewsScreen), reached by tapping this card, same pattern
// as ProfileInfoCard's bio row.
import { useTheme } from "../../theme/ThemeContext";
export default function ReviewsCard({
  reviews,
  reviewsLoading,
  reviewsError,
  onRetry,
  avgRating,
  onPress
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  return <Card variant="dark" style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardLabel}>REVIEWS</Text>
        {reviews.length > 0 && <View style={styles.ratingPill}>
            <Icon name="star" size="xs" color="default" />
            <Text style={styles.ratingPillText}> {avgRating} · {reviews.length} reviews</Text>
          </View>}
      </View>

      {reviewsLoading ? <LoadingState fullScreen={false} /> : reviewsError ? <ErrorState fullScreen={false} message="Couldn't load reviews" onRetry={onRetry} /> : reviews.length === 0 ? <Text style={styles.emptyHint}>No reviews yet — complete jobs to start getting reviews.</Text> : <TouchableOpacity style={styles.reviewsBtn} onPress={onPress} activeOpacity={0.7}>
          <View style={{
        flex: 1
      }}>
            <View style={styles.starsRow}>
              {Array.from({
            length: 5
          }).map((_, i) => <Icon key={i} name="star" size="xs" color={i < Math.round(avgRating) ? 'default' : 'muted'} />)}
            </View>
            {!!reviews[0]?.rating_comment?.trim() && <Text style={styles.teaserText} numberOfLines={1}>“{reviews[0].rating_comment}”</Text>}
          </View>
          <Icon name="chevron-right" size="sm" color="muted" />
        </TouchableOpacity>}
    </Card>;
}
const createStyles = colors => StyleSheet.create({
  card: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    padding: spacing.sm
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs
  },
  cardLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.text.muted,
    letterSpacing: 1,
    textTransform: 'uppercase'
  },
  ratingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.brand.light + '1F',
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2
  },
  ratingPillText: {
    color: colors.brand.default,
    fontSize: 11,
    fontWeight: '700'
  },
  reviewsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
    paddingHorizontal: 2
  },
  starsRow: {
    flexDirection: 'row',
    gap: 2,
    marginBottom: 2
  },
  teaserText: {
    fontSize: 12,
    color: colors.text.invertedSecondary,
    fontStyle: 'italic'
  },
  emptyHint: {
    fontSize: 13,
    color: colors.text.secondary,
    fontStyle: 'italic',
    lineHeight: 20
  }
});