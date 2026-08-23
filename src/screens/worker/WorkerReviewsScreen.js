import React from 'react';
import { View, FlatList, StyleSheet } from 'react-native';
import { Text, Icon, EmptyState } from '../../components/ui';
import OfflineBanner from '../../components/OfflineBanner';
import { spacing, radii } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
import { useScreenTracking } from '../../hooks/useScreenTracking';
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function formatDayMonthYear(dateStr) {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}

// Dedicated Reviews screen — pulled out of WorkerProfileScreen's inline
// "See all" toggle, same pattern as WorkerBioScreen. Reviews are already
// loaded on WorkerProfileScreen (loadReviews), so they're passed in via
// route params rather than re-fetched here.
export default function WorkerReviewsScreen({
  route
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  const {
    reviews = [],
    avgRating = null
  } = route?.params || {};
  useScreenTracking('WorkerReviews');
  return <View style={styles.container}>
      <OfflineBanner />
      {reviews.length > 0 && <View style={styles.summaryBar}>
          <Icon name="star" size="sm" color="default" />
          <Text style={styles.summaryText}> {avgRating} average · {reviews.length} reviews</Text>
        </View>}
      <FlatList data={reviews} keyExtractor={(_, idx) => String(idx)} contentContainerStyle={styles.listContent} ListEmptyComponent={<EmptyState icon="star" title="No reviews yet" desc="Complete jobs to start getting reviews" />} renderItem={({
      item: r
    }) => <View style={styles.reviewCard}>
            <View style={styles.reviewTop}>
              <View style={styles.starsRow}>
                {Array.from({
            length: 5
          }).map((_, i) => <Icon key={i} name="star" size="xs" color={i < r.rating ? 'default' : 'muted'} />)}
              </View>
              {!!r.rated_at && <Text style={styles.reviewDate}>{formatDayMonthYear(r.rated_at)}</Text>}
            </View>
            {!!r.rating_comment?.trim() && <Text style={styles.reviewComment}>{r.rating_comment}</Text>}
          </View>} />
    </View>;
}
const createStyles = colors => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface.background
  },
  // THEME FIX (#Issueii): was pinned to the always-dark surface.dark token.
  summaryBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    backgroundColor: colors.surface.cardAlt
  },
  summaryText: {
    color: colors.text.primary,
    fontWeight: '700',
    fontSize: 13
  },
  listContent: {
    padding: spacing.lg,
    flexGrow: 1
  },
  reviewCard: {
    backgroundColor: colors.surface.card,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.surface.border
  },
  reviewTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs
  },
  starsRow: {
    flexDirection: 'row',
    gap: 2
  },
  reviewDate: {
    fontSize: 11,
    color: colors.text.muted
  },
  reviewComment: {
    fontSize: 13,
    color: colors.text.secondary,
    lineHeight: 19
  }
});