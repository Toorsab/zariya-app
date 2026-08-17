import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text, LoadingState, ErrorState, EmptyState, Skeleton, Icon } from '../ui';
import { spacing, radii } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
export default function ServiceGrid({
  services,
  loading,
  error,
  selectedService,
  getServiceMeta,
  onSelect,
  onRetry
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  if (loading) {
    return <View style={styles.grid}>
        <Skeleton variant="serviceCard" count={4} />
      </View>;
  }
  if (error) {
    return <View style={styles.grid}>
        <ErrorState fullScreen={false} message="Could not load services" onRetry={onRetry} />
      </View>;
  }
  if (services.length === 0) {
    return <View style={styles.grid}>
        <EmptyState fullScreen={false} icon="tool" title="No services available right now" />
      </View>;
  }
  const wrap = services.length > 3;
  return <View style={[styles.grid, wrap && styles.gridWrap]}>
      {services.map(s => {
      const meta = getServiceMeta(services, s.service_type);
      const isSelected = selectedService === s.service_type;
      return <TouchableOpacity key={s.service_type} style={[styles.card, wrap && styles.cardWide, isSelected && {
        borderColor: meta.accent,
        borderWidth: 2
      }]} onPress={() => onSelect(s.service_type)}>
            <View style={[styles.iconWrap, {
          backgroundColor: meta.color
        }]}>
              <Icon name={meta.iconName} size="md" color={isSelected ? meta.accent : 'primary'} />
            </View>
            <Text variant="label" style={{
          marginTop: spacing.sm
        }}>{meta.label}</Text>
            {isSelected && <View style={[styles.selectedBadge, {
          backgroundColor: meta.accent
        }]}>
                <Text style={{
            color: colors.text.inverse,
            fontSize: 11,
            fontWeight: '800'
          }}>✓</Text>
              </View>}
          </TouchableOpacity>;
    })}
    </View>;
}
const createStyles = colors => StyleSheet.create({
  grid: {
    flexDirection: 'row',
    paddingHorizontal: spacing.lg,
    gap: spacing.md
  },
  gridWrap: {
    flexWrap: 'wrap'
  },
  centered: {
    justifyContent: 'center',
    paddingVertical: 30
  },
  retryBtn: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg
  },
  card: {
    flex: 1,
    backgroundColor: colors.surface.card,
    borderRadius: radii.lg,
    padding: spacing.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.surface.border,
    position: 'relative'
  },
  cardWide: {
    flexBasis: '30%',
    flexGrow: 0,
    marginBottom: spacing.md
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center'
  },
  selectedBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center'
  }
});