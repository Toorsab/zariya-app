import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useNetworkStatus } from '../utils/network';
import Icon from './ui/Icon';
import { colors, spacing } from '../theme/tokens';

// Drop this component at the top of any screen that needs offline awareness.
// It auto-shows/hides — zero props needed.
export default function OfflineBanner() {
  const isConnected = useNetworkStatus();

  if (isConnected) return null;

  return (
    <View style={styles.banner}>
      <Icon name="wifi-off" size="xs" color="inverse" />
      <Text style={styles.text}>Internet nahi hai — kuch features kaam nahi karein ge</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: colors.surface.dark,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    gap: spacing.sm,
    zIndex: 999,
  },
  text: { color: colors.text.inverse, fontSize: 12, fontWeight: '600', flex: 1 },
});
