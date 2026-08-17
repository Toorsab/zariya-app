import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text, Icon } from './ui';
import { spacing } from '../theme/tokens';

// Usage: <ScreenHeader title="Worker Select Karein" onBack={() => navigation.goBack()} />
//        <ScreenHeader title="Kaam History" />   — no back button, tab-root screen
//
// Standardizes the dark (surface.dark) top bar with "← Wapas" back link used
// across several screens (WorkerSelectionScreen, WorkerHistoryScreen) that
// previously each hand-rolled their own header StyleSheet.
import { useTheme } from "../theme/ThemeContext";
export default function ScreenHeader({
  title,
  onBack,
  right
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  return <View style={styles.header}>
      {onBack ? <TouchableOpacity onPress={onBack} style={styles.backBtn} hitSlop={{
      top: 8,
      bottom: 8,
      left: 8,
      right: 8
    }}>
          <Icon name="chevron-left" size="md" color="inverse" />
        </TouchableOpacity> : <View style={styles.backBtn} />}
      <Text variant="h3" style={{
      color: colors.text.inverse,
      fontSize: 16
    }}>{title}</Text>
      <View style={styles.right}>{right || null}</View>
    </View>;
}
const createStyles = colors => StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: 55,
    paddingBottom: spacing.lg,
    backgroundColor: colors.surface.dark
  },
  backBtn: {
    width: 60
  },
  right: {
    width: 60,
    alignItems: 'flex-end'
  }
});