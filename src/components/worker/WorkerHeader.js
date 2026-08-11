import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text, Icon } from '../ui';
import { colors, spacing, radii } from '../../theme/tokens';

export default function WorkerHeader({ name, serviceIconName, serviceType, onLogout }) {
  return (
    <View style={styles.header}>
      <View style={styles.left}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{name?.[0]?.toUpperCase()}</Text>
        </View>
        <View>
          <Text style={{ color: colors.text.inverse, fontSize: 16, fontWeight: '700' }}>{name}</Text>
          <Text style={{ color: colors.brand.default, fontSize: 12, marginTop: 1 }}>
            <Icon name={serviceIconName} size="xs" color="default" /> {serviceType?.replace(/_/g, ' ')}
          </Text>
        </View>
      </View>
      <TouchableOpacity style={styles.logoutBtn} onPress={onLogout}>
        <Text style={{ color: colors.brand.default, fontSize: 12, fontWeight: '600' }}>Logout</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: spacing.xl, paddingTop: 55, paddingBottom: spacing.lg,
    backgroundColor: colors.surface.dark,
  },
  left: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.brand.default, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.text.inverse, fontWeight: '800', fontSize: 18 },
  logoutBtn: { backgroundColor: 'rgba(255,255,255,0.1)', paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radii.pill },
});
