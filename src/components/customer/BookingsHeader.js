import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text, Avatar } from '../ui';
import { spacing } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
export default function BookingsHeader({
  name,
  count,
  onAvatarPress
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  return <View style={styles.header}>
      <View>
        <Text style={styles.title}>Meri Bookings</Text>
        <Text style={styles.count}>{count} total</Text>
      </View>
      <TouchableOpacity onPress={onAvatarPress}>
        <Avatar name={name} size="sm" style={{
        borderWidth: 2,
        borderColor: colors.brand.default
      }} />
      </TouchableOpacity>
    </View>;
}
const createStyles = colors => StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingTop: 55,
    paddingBottom: spacing.lg,
    backgroundColor: colors.surface.dark
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.text.inverse
  },
  count: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.4)',
    fontWeight: '600'
  }
});