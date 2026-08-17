import React from 'react';
import { View, StyleSheet } from 'react-native';
import { spacing, radii } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
export default function Skeleton({
  variant = 'card',
  count = 3,
  color
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  if (variant === 'serviceCard') {
    return <View style={styles.serviceGrid}>
        {Array.from({
        length: count
      }).map((_, i) => <View key={i} style={styles.serviceCard}>
            <View style={styles.imageSkeleton} />
            <View style={styles.textSkeleton} />
            <View style={[styles.textSkeleton, styles.textSkeletonShort]} />
          </View>)}
      </View>;
  }
  if (variant === 'bookingCard') {
    return <View style={styles.bookingList}>
        {Array.from({
        length: count
      }).map((_, i) => <View key={i} style={styles.bookingCard}>
            <View style={styles.bookingHeaderSkeleton}>
              <View style={styles.circleSkeleton} />
              <View style={styles.textSkeleton} />
              <View style={styles.textSkeletonShort} />
            </View>
            <View style={styles.bookingBodySkeleton}>
              <View style={styles.textSkeleton} />
              <View style={styles.textSkeletonShort} />
              <View style={styles.textSkeletonShort} />
            </View>
            <View style={styles.bookingFooterSkeleton}>
              <View style={styles.buttonSkeleton} />
              <View style={styles.buttonSkeleton} />
            </View>
          </View>)}
      </View>;
  }
  if (variant === 'workerCard') {
    return <View style={styles.workerList}>
        {Array.from({
        length: count
      }).map((_, i) => <View key={i} style={styles.workerCard}>
            <View style={styles.workerHeaderSkeleton}>
              <View style={styles.circleSkeletonLarge} />
              <View style={styles.workerInfoSkeleton}>
                <View style={styles.textSkeleton} />
                <View style={styles.textSkeletonShort} />
              </View>
            </View>
            <View style={styles.workerBodySkeleton}>
              <View style={styles.textSkeleton} />
              <View style={styles.textSkeletonShort} />
            </View>
            <View style={styles.workerFooterSkeleton}>
              <View style={styles.buttonSkeleton} />
            </View>
          </View>)}
      </View>;
  }
  if (variant === 'listItem') {
    const skeletonColor = color || colors.surface.border;
    return <View style={styles.listSkeleton}>
        {Array.from({
        length: count
      }).map((_, i) => <View key={i} style={styles.listItemSkeleton}>
            <View style={styles.circleSkeleton} />
            <View style={styles.listItemTextSkeleton}>
              <View style={[styles.textSkeleton, {
            backgroundColor: skeletonColor
          }]} />
              <View style={[styles.textSkeletonShort, {
            backgroundColor: skeletonColor
          }]} />
            </View>
          </View>)}
      </View>;
  }

  // Default card skeleton
  return <View style={styles.defaultSkeleton}>
      {Array.from({
      length: count
    }).map((_, i) => <View key={i} style={styles.cardSkeleton}>
          <View style={styles.imageSkeleton} />
          <View style={styles.textSkeleton} />
          <View style={styles.textSkeletonShort} />
          <View style={styles.textSkeletonShort} />
        </View>)}
    </View>;
}
const createStyles = colors => StyleSheet.create({
  serviceGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    justifyContent: 'center'
  },
  serviceCard: {
    width: 120,
    alignItems: 'center',
    gap: spacing.sm
  },
  imageSkeleton: {
    width: 120,
    height: 120,
    borderRadius: radii.xl,
    backgroundColor: colors.surface.border
  },
  textSkeleton: {
    width: '100%',
    height: 14,
    borderRadius: radii.sm,
    backgroundColor: colors.surface.border
  },
  textSkeletonShort: {
    width: '60%',
    height: 12,
    borderRadius: radii.sm,
    backgroundColor: colors.surface.border
  },
  bookingList: {
    gap: spacing.md
  },
  bookingCard: {
    backgroundColor: colors.surface.card,
    borderRadius: radii.xl,
    padding: spacing.lg,
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.surface.border
  },
  bookingHeaderSkeleton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md
  },
  bookingBodySkeleton: {
    gap: spacing.xs
  },
  bookingFooterSkeleton: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.sm
  },
  circleSkeleton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface.border
  },
  buttonSkeleton: {
    flex: 1,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.surface.border
  },
  workerList: {
    gap: spacing.md
  },
  workerCard: {
    backgroundColor: colors.surface.card,
    borderRadius: radii.xl,
    padding: spacing.lg,
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.surface.border
  },
  workerHeaderSkeleton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md
  },
  circleSkeletonLarge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.surface.border
  },
  workerInfoSkeleton: {
    flex: 1,
    gap: spacing.xs
  },
  workerBodySkeleton: {
    gap: spacing.xs
  },
  workerFooterSkeleton: {
    marginTop: spacing.sm
  },
  listSkeleton: {
    gap: spacing.md
  },
  listItemSkeleton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm
  },
  listItemTextSkeleton: {
    flex: 1,
    gap: spacing.xs
  },
  defaultSkeleton: {
    gap: spacing.md
  },
  cardSkeleton: {
    backgroundColor: colors.surface.card,
    borderRadius: radii.xl,
    padding: spacing.lg,
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.surface.border
  }
});