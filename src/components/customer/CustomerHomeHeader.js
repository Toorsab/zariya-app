import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text, Avatar } from '../ui';
import { colors, spacing } from '../../theme/tokens';

export default function CustomerHomeHeader({ name, onAvatarPress }) {
  return (
    <View style={styles.header}>
      <View>
        <Text style={{ color: colors.text.muted, fontSize: 14 }}>Assalam o Alaikum</Text>
        <Text style={{ color: colors.text.inverse, fontSize: 20, fontWeight: '800' }}>{name}</Text>
      </View>
      <TouchableOpacity onPress={onAvatarPress}>
        <Avatar name={name} size="md" />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: spacing.lg, marginBottom: spacing.lg,
  },
});
