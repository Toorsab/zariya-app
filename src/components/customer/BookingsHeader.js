import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text } from '../ui';
import { colors, spacing } from '../../theme/tokens';

export default function BookingsHeader({ name, count, onAvatarPress }) {
  return (
    <View style={styles.header}>
      <View>
        <Text style={styles.title}>Meri Bookings</Text>
        <Text style={styles.count}>{count} total</Text>
      </View>
      <TouchableOpacity style={styles.avatar} onPress={onAvatarPress}>
        <Text style={styles.avatarInitial}>{name?.[0]?.toUpperCase() || '?'}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: spacing.xl, paddingTop: 55, paddingBottom: spacing.lg, backgroundColor: colors.surface.dark,
  },
  title: { fontSize: 22, fontWeight: '800', color: colors.text.inverse },
  count: { fontSize: 13, color: 'rgba(255,255,255,0.4)', fontWeight: '600' },
  avatar: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface.darkBg,
    borderWidth: 2, borderColor: colors.brand.default, alignItems: 'center', justifyContent: 'center',
  },
  avatarInitial: { color: colors.brand.default, fontSize: 16, fontWeight: '800' },
});
