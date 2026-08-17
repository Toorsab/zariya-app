import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text, Avatar } from '../ui';
import { spacing } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
export default function CustomerHomeHeader({
  name,
  onAvatarPress
}) {
  const {
    colors
  } = useTheme();
  return <View style={styles.header}>
      <View>
        {/* BUG FIX (greeting-unclear): was two lines — a muted "Assalam o
            Alaikum" label above a separate bold name line, which read as
            disconnected. Combined into one clear "AOA, {name}!" line. */}
        <Text style={{
        color: colors.text.inverse,
        fontSize: 20,
        fontWeight: '800'
      }}>AOA, {name}!</Text>
      </View>
      <TouchableOpacity onPress={onAvatarPress}>
        <Avatar name={name} size="md" />
      </TouchableOpacity>
    </View>;
}
const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.lg
  }
});