import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text, Card, LoadingState, ErrorState, EmptyState, Icon } from '../ui';
import { colors, spacing, radii } from '../../theme/tokens';

const MONTHS_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function formatDayMonthYear(dateStr) {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}

export default function ReviewsCard({ reviews, reviewsLoading, reviewsError, onRetry, avgRating, showAllReviews, onToggleShowAll }) {
  return (
    <Card variant="dark" style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardLabel}>REVIEWS</Text>
        {reviews.length > 0 && (
          <View style={styles.ratingPill}>
            <Icon name="star" size="xs" color="default" />
            <Text style={styles.ratingPillText}> {avgRating} · {reviews.length} reviews</Text>
          </View>
        )}
      </View>

      {reviewsLoading ? (
        <LoadingState fullScreen={false} />
      ) : reviewsError ? (
        <ErrorState fullScreen={false} message="Couldn't load reviews" onRetry={onRetry} />
      ) : reviews.length === 0 ? (
        <EmptyState fullScreen={false} icon="star" title="No reviews yet" desc="Complete jobs to start getting reviews" />
      ) : (
        <>
          {(showAllReviews ? reviews : reviews.slice(0, 1)).map((r, idx) => (
            <View key={idx} style={styles.reviewCard}>
              <View style={styles.reviewTop}>
                <View style={styles.starsRow}>
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Icon key={i} name="star" size="xs" color={i < r.rating ? 'default' : 'muted'} />
                  ))}
                </View>
                {!!r.rated_at && <Text style={styles.reviewDate}>{formatDayMonthYear(r.rated_at)}</Text>}
              </View>
              {!!r.rating_comment?.trim() && (
                <Text style={styles.reviewComment} numberOfLines={showAllReviews ? 3 : 2}>{r.rating_comment}</Text>
              )}
            </View>
          ))}
          {reviews.length > 1 && (
            <TouchableOpacity style={styles.seeAllBtn} onPress={onToggleShowAll}>
              <View style={styles.seeAllInner}>
                <Icon name={showAllReviews ? 'chevron-up' : 'chevron-down'} size="xs" color="default" />
                <Text style={styles.seeAllBtnText}> {showAllReviews ? 'Show less' : `See all (${reviews.length})`}</Text>
              </View>
            </TouchableOpacity>
          )}
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: spacing.lg, marginTop: spacing.md, padding: spacing.sm },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.xs },
  cardLabel: { fontSize: 11, fontWeight: '700', color: colors.text.muted, letterSpacing: 1, textTransform: 'uppercase' },
  ratingPill: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.brand.light + '1F', borderRadius: radii.pill, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  ratingPillText: { color: colors.brand.default, fontSize: 11, fontWeight: '700' },
  reviewCard: { backgroundColor: colors.surface.dark, borderRadius: radii.md, padding: spacing.xs, marginBottom: 4, borderWidth: 1, borderColor: colors.surface.darkAlt },
  reviewTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 },
  starsRow: { flexDirection: 'row', gap: 2 },
  reviewDate: { fontSize: 10, color: colors.text.muted },
  reviewComment: { fontSize: 12, color: colors.text.invertedSecondary, lineHeight: 15 },
  seeAllBtn: { backgroundColor: colors.brand.light + '1F', borderRadius: radii.pill, paddingVertical: 6, alignItems: 'center', marginTop: 2, borderWidth: 1, borderColor: colors.brand.default + '4D' },
  seeAllInner: { flexDirection: 'row', alignItems: 'center' },
  seeAllBtnText: { color: colors.brand.default, fontWeight: '700', fontSize: 12 },
  emptyHint: { fontSize: 13, color: colors.text.secondary, fontStyle: 'italic', lineHeight: 20 },
});
