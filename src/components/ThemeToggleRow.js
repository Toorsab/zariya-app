import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import Text from './ui/Text';
import Icon from './ui/Icon';
import { spacing, radii } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';

// Usage: <ThemeToggleRow />                — on a regular light card (Worker Profile)
//        <ThemeToggleRow dark />           — on a dark surface (Customer Sidebar)
//
// Three-way Light / Dark / System picker. "System" (the default) follows
// the phone's OS setting; picking Light or Dark pins it and is remembered
// (see src/theme/ThemeContext.js — persisted via AsyncStorage).
const OPTIONS = [
  { key: 'light', label: 'Light', icon: 'sun' },
  { key: 'dark', label: 'Dark', icon: 'moon' },
  { key: 'system', label: 'System', icon: 'smartphone' },
];

export default function ThemeToggleRow({ dark = false, style }) {
  const { colors, mode, setMode } = useTheme();
  const styles = createStyles(colors, dark);
  const mutedIconColor = colors.text.muted;
  const labelIconColor = dark ? colors.text.inverse : colors.text.secondary;

  return (
    <View style={[styles.wrap, style]}>
      <View style={styles.labelRow}>
        <Icon name="moon" size="sm" color={labelIconColor} />
        <Text variant="body" style={styles.label}>Appearance</Text>
      </View>
      <View style={styles.segmentWrap}>
        {OPTIONS.map((opt) => {
          const active = mode === opt.key;
          return (
            <TouchableOpacity
              key={opt.key}
              style={[styles.segment, active && styles.segmentActive]}
              onPress={() => setMode(opt.key)}
              activeOpacity={0.7}
            >
              <Icon name={opt.icon} size="xs" color={active ? colors.brand.default : mutedIconColor} />
              <Text
                variant="caption"
                style={[styles.segmentText, active && styles.segmentTextActive]}
              >
                {opt.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const createStyles = (colors, dark) => StyleSheet.create({
  wrap: { paddingVertical: spacing.sm },
  labelRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  label: {
    marginLeft: spacing.sm,
    fontWeight: '600',
    color: dark ? colors.text.inverse : colors.text.primary,
  },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: dark ? colors.surface.darkAlt : colors.surface.cardAlt,
    borderRadius: radii.md,
    padding: 3,
    gap: 3,
  },
  segment: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: spacing.sm,
    borderRadius: radii.sm,
  },
  segmentActive: {
    backgroundColor: dark ? colors.surface.dark : colors.surface.card,
  },
  segmentText: {
    color: dark ? colors.text.muted : colors.text.secondary,
    fontWeight: '600',
  },
  segmentTextActive: {
    color: colors.brand.default,
  },
});
