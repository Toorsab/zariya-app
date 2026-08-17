import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text, Card, Badge, Icon, Avatar } from '../ui';
import { spacing, radii } from '../../theme/tokens';

// PERFORMANCE: previously this whole card was an inline arrow function
// inside WorkerSelectionScreen's <FlatList renderItem={...}> — a new
// function (and new JSX tree) was created on every render of the screen,
// and every row re-rendered whenever the screen re-rendered (e.g. once per
// `topRatedId` recompute), regardless of whether that individual worker's
// data actually changed. Extracting it into its own component wrapped in
// React.memo lets a row skip re-rendering when its own props are unchanged.
// Same JSX, same styles, same behavior — no logic moved or altered.
import { useTheme } from "../../theme/ThemeContext";
function WorkerListItem({
  item,
  isTopRated,
  accentColor,
  onSelect,
  onViewProfile
}) {
  const {
    colors,
    elevation
  } = useTheme();
  const styles = createStyles(colors, elevation);
  return <Card style={[styles.workerCard, isTopRated && styles.workerCardTop]}>
      {isTopRated && <View style={styles.topRatedTag}>
          <Icon name="star" size="xs" color="inverse" />
          <Text style={{
        color: colors.text.inverse,
        fontSize: 10,
        fontWeight: '800'
      }}> TOP RATED</Text>
        </View>}
      <View style={styles.workerRow}>
        {/* Tapping the photo/name opens the worker's public profile (reviews,
            job count, bio) — separate from "Select →" which books directly,
            same as tapping a seller's name vs. "Buy" on a marketplace listing. */}
        <TouchableOpacity style={styles.workerTapArea} activeOpacity={0.7} onPress={() => onViewProfile(item)}>
          <Avatar uri={item.profile_photo_url} name={item.name} size="md" style={{
          marginRight: spacing.md
        }} />
          <View style={styles.workerInfo}>
            <View style={styles.workerNameRow}>
              <Text variant="bodyStrong">{item.name}</Text>
              {item.is_verified && <Badge variant="success">Verified</Badge>}
            </View>
            <View style={styles.metaRow}>
              {item.avg_rating > 0 ? <View style={styles.ratingRow}>
                  <Icon name="star" size="xs" color="default" />
                  <Text variant="caption" style={{
                color: colors.brand.default,
                fontWeight: '700'
              }}>
                    {' '}{Number(item.avg_rating).toFixed(1)}
                  </Text>
                </View> : <Text variant="caption" color="muted">New worker</Text>}
              <View style={styles.availBadge}>
                <View style={styles.availDot} />
                <Text variant="caption" style={{
                color: colors.semantic.success,
                fontWeight: '600'
              }}>
                  Available
                </Text>
              </View>
            </View>
          </View>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.bookBtn, {
        backgroundColor: accentColor
      }, isTopRated && styles.bookBtnProminent]} onPress={() => onSelect(item)}>
          <Text style={{
          color: colors.text.inverse,
          fontWeight: '700',
          fontSize: 13
        }}>Select</Text>
          <Icon name="arrow-right" size="xs" color="inverse" />
        </TouchableOpacity>
      </View>
    </Card>;
}
export default React.memo(WorkerListItem);
const createStyles = (colors, elevation) => StyleSheet.create({
  workerCard: {
    marginBottom: spacing.sm
  },
  workerCardTop: {
    borderWidth: 2,
    borderColor: colors.brand.default
  },
  topRatedTag: {
    position: 'absolute',
    top: -1,
    left: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.brand.default,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderBottomLeftRadius: radii.sm,
    borderBottomRightRadius: radii.sm
  },
  workerRow: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  workerTapArea: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center'
  },
  workerInfo: {
    flex: 1
  },
  workerNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.xs
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  availBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4
  },
  availDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.semantic.success
  },
  bookBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: radii.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md
  },
  bookBtnProminent: {
    paddingHorizontal: spacing.xl,
    ...elevation.raised
  }
});