import React from 'react';
import { TouchableOpacity, StyleSheet } from 'react-native';
import Text from '../ui/Text';
import Icon from '../ui/Icon';
import { spacing, radii } from '../../theme/tokens';

// Usage:
//   <OptionCard layout="block" icon="user" label="Customer" desc="Service chahiye"
//               selected={role === 'customer'} onPress={() => setRole('customer')} />
//   <OptionCard layout="chip" label="Karachi" selected={city === 'Karachi'} onPress={...} />
//   <OptionCard layout="row" icon="tool" label="Electrician" selected={...} onPress={...} />
//
// `icon` is a Feather icon name (see ui/Icon.js).
//
// Consolidates RegisterScreen's roleBtn/cityCard/serviceCard and
// CompleteProfileScreen's identical duplicates of the same three patterns —
// same selected/unselected color logic (brand.light bg + brand.dark text
// when active), just three different layouts of the same underlying idea.
import { useTheme } from "../../theme/ThemeContext";
export default function OptionCard({
  layout = 'block',
  icon,
  label,
  desc,
  selected = false,
  onPress,
  style
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  if (layout === 'chip') {
    return <TouchableOpacity style={[styles.chip, selected && styles.chipActive, style]} onPress={onPress} activeOpacity={0.75}>
        <Text variant="label" style={{
        color: selected ? colors.brand.dark : colors.text.secondary
      }}>
          {label}
        </Text>
        {selected && <Icon name="check" size="sm" color="default" style={styles.checkmark} />}
      </TouchableOpacity>;
  }
  if (layout === 'row') {
    return <TouchableOpacity style={[styles.row, selected && styles.rowActive, style]} onPress={onPress} activeOpacity={0.75}>
        {icon ? <Icon name={icon} size="md" color={selected ? 'dark' : 'secondary'} style={styles.rowIcon} /> : null}
        <Text variant="bodyStrong" style={{
        flex: 1,
        color: selected ? colors.brand.dark : colors.text.primary
      }}>
          {label}
        </Text>
        {selected && <Icon name="check" size="sm" color="default" style={styles.checkmark} />}
      </TouchableOpacity>;
  }

  // 'block' — three-line role card (icon on top, label, small desc)
  return <TouchableOpacity style={[styles.block, selected && styles.blockActive, style]} onPress={onPress} activeOpacity={0.75}>
      {icon ? <Icon name={icon} size="lg" color={selected ? 'dark' : 'secondary'} style={styles.blockIcon} /> : null}
      <Text variant="bodyStrong" style={{
      color: selected ? colors.brand.dark : colors.text.secondary
    }}>
        {label}
      </Text>
      {desc ? <Text variant="caption" color="muted" style={{
      marginTop: 2
    }}>{desc}</Text> : null}
    </TouchableOpacity>;
}
const createStyles = colors => StyleSheet.create({
  // block
  block: {
    flex: 1,
    padding: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: 2,
    borderColor: colors.surface.border,
    backgroundColor: colors.surface.background,
    alignItems: 'center'
  },
  blockActive: {
    borderColor: colors.brand.default,
    backgroundColor: colors.brand.light
  },
  blockIcon: {
    marginBottom: spacing.xs
  },
  // chip
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 2,
    borderColor: colors.surface.border,
    backgroundColor: colors.surface.background
  },
  chipActive: {
    borderColor: colors.brand.default,
    backgroundColor: colors.brand.light
  },
  // row
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.md,
    borderWidth: 2,
    borderColor: colors.surface.border,
    backgroundColor: colors.surface.background,
    marginBottom: spacing.sm
  },
  rowActive: {
    borderColor: colors.brand.default,
    backgroundColor: colors.brand.light
  },
  rowIcon: {},
  checkmark: {}
});