import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import Text from './Text';
import Icon from './Icon';
import { spacing, rowHeight } from '../../theme/tokens';

// Usage: <ListItem label="Phone Number" value="+92 300 1234567" />
//        <ListItem icon="bell" label="Notifications" onPress={openSettings} showChevron />
//        <ListItem label="Delete Account" onPress={confirmDelete} destructive />
//        <ListItem dark label="Security" value="Pending review" showChevron />
//
// THEME FIX (#Issueii): `dark` used to force label/value to the fixed
// text.inverse/invertedSecondary colors for use on the old "always dark"
// Card variant="dark" surface. That surface now themes normally (see
// Card.js), so `dark` no longer needs special-cased colors — it resolves
// through the same text.primary/secondary tokens everything else uses,
// which already flip correctly between Light and Dark mode. Kept as a
// prop (rather than removed) so existing call sites don't need touching.
//
// Standardizes "settings/profile row" patterns (ProfileInfoCard,
// SecurityCard, CustomerProfileScreen rows, etc.) that
// were each independently wrapping a label+value+chevron combination in
// its own card/style block. Use this for simple rows instead of a Card —
// stack several inside one Card or between Dividers for a settings section.
import { useTheme } from "../../theme/ThemeContext";
export default function ListItem({
  icon,
  label,
  value,
  onPress,
  showChevron = false,
  destructive = false,
  dark = false,
  right,
  style
}) {
  const {
    colors
  } = useTheme();
  const Wrapper = onPress ? TouchableOpacity : View;
  const labelColor = destructive ? colors.semantic.danger : colors.text.primary;
  const valueColor = colors.text.secondary;
  return <Wrapper activeOpacity={0.6} onPress={onPress} style={[styles.row, style]}>
      {icon ? <View style={styles.iconWrap}>
          <Icon name={icon} size="sm" color={destructive ? 'danger' : 'muted'} />
        </View> : null}
      <Text variant="body" style={[styles.label, {
      color: labelColor
    }, destructive && {
      fontWeight: '700'
    }]} numberOfLines={1}>
        {label}
      </Text>
      {value != null ? <Text variant="body" numberOfLines={1} style={[styles.value, {
      color: valueColor
    }]}>
          {value}
        </Text> : null}
      {right || null}
      {showChevron ? <Icon name="chevron-right" size="sm" color="muted" style={styles.chevron} /> : null}
    </Wrapper>;
}
const styles = StyleSheet.create({
  row: {
    minHeight: rowHeight,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md
  },
  iconWrap: {
    width: 28,
    alignItems: 'flex-start',
    marginRight: spacing.sm
  },
  label: {
    flex: 1
  },
  value: {
    marginLeft: spacing.sm,
    maxWidth: '45%'
  },
  chevron: {
    marginLeft: spacing.sm
  }
});