import React from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { useNetworkStatus } from '../utils/network';

// Drop this component at the top of any screen that needs offline awareness.
// It auto-shows/hides — zero props needed.
export default function OfflineBanner() {
  const isConnected = useNetworkStatus();

  if (isConnected) return null;

  return (
    <View style={styles.banner}>
      <Text style={styles.icon}>📵</Text>
      <Text style={styles.text}>Internet nahi hai — kuch features kaam nahi karein ge</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: '#1C1C2E',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
    zIndex: 999,
  },
  icon: { fontSize: 14 },
  text: { color: '#fff', fontSize: 12, fontWeight: '600', flex: 1 },
});
