import React from 'react';
import { View, Switch, StyleSheet } from 'react-native';
import { Text } from '../ui';
import { spacing, radii } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
export default function AvailabilityCard({
  available,
  onToggle
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  return <View style={[styles.card, available ? styles.on : styles.off]}>
      <View style={styles.left}>
        <View style={[styles.dot, {
        backgroundColor: available ? colors.semantic.success : colors.text.muted
      }]} />
        <View>
          <Text variant="bodyStrong">{available ? 'You\'re Online' : 'You\'re Offline'}</Text>
          <Text variant="caption" color="secondary">
            {available ? 'Receiving job offers' : 'Not accepting jobs right now'}
          </Text>
        </View>
      </View>
      <Switch value={available} onValueChange={onToggle} trackColor={{
      false: colors.surface.border,
      true: colors.semantic.success
    }} thumbColor={colors.text.inverse} />
    </View>;
}
const createStyles = colors => StyleSheet.create({
  card: {
    margin: spacing.lg,
    borderRadius: radii.xl,
    padding: spacing.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5
  },
  on: {
    backgroundColor: colors.semantic.successLight,
    borderWidth: 1,
    borderColor: colors.semantic.success + '55'
  },
  off: {
    backgroundColor: colors.surface.cardAlt,
    borderWidth: 1,
    borderColor: colors.surface.border
  }
});