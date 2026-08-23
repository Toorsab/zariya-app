import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import Text from './ui/Text';
import Icon from './ui/Icon';
import { spacing, radii } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';

// Usage: <ThemeToggleRow />
//
// Three-way Light / Dark / System picker. "System" (the default) follows
// the phone's OS setting; picking Light or Dark pins it and is remembered
// (see src/theme/ThemeContext.js — persisted via AsyncStorage).
//
// THEME FIX (#Issueii): the `dark` prop used to switch this row to a
// second, fixed-dark color set for use on the app's "always dark"
// surfaces (Worker Profile card, Customer Sidebar). Both of those surfaces
// now theme normally (see Card.js / CustomerSidebar.js), so this row no
// longer needs a separate branch — it just follows colors.text/surface
// like everything else, which is already correct in both Light and Dark
// mode.
const OPTIONS = [
  { key: 'light', label: 'Light', icon: 'sun' },
  { key: 'dark', label: 'Dark', icon: 'moon' },
  { key: 'system', label: 'System', icon: 'smartphone' },
];

export default function ThemeToggleRow({ style }) {
  const { colors, mode, setMode } = useTheme();
  const styles = createStyles(colors);
  const mutedIconColor = colors.text.muted;

  return (
    <View style={[styles.wrap, style]}>
      <View style={styles.labelRow}>
        <Icon name="moon" size="sm" color={colors.text.secondary} />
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

const createStyles = (colors) => StyleSheet.create({
  wrap: { paddingVertical: spacing.sm },
  labelRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  label: {
    marginLeft: spacing.sm,
    fontWeight: '600',
    color: colors.text.primary,
  },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: colors.surface.cardAlt,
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
    backgroundColor: colors.surface.card,
  },
  segmentText: {
    color: colors.text.secondary,
    fontWeight: '600',
  },
  segmentTextActive: {
    color: colors.brand.default,
  },
});
