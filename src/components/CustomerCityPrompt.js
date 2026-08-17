import React, { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Text, Icon, Dropdown } from './ui';
import { spacing, radii } from '../theme/tokens';

// CustomerCityPrompt — shown near the top of CustomerHomeScreen when a
// customer's profile has no city set. Mirrors WorkerCityPrompt.js (same
// deferred-onboarding pattern, same non-modal banner styling) but with
// customer-appropriate copy — the worker version's subtitle talks about
// "the city where you provide service", which doesn't apply here.
//
// Usage:
//   {!profile?.city && (
//     <CustomerCityPrompt cities={enabledCities} onSelect={handleSaveCity} saving={savingCity} />
//   )}
//
// Picking a city from the dropdown saves immediately (no separate confirm
// step) and the parent removes this from the tree once profile.city is set.
import { useTheme } from "../theme/ThemeContext";
export default function CustomerCityPrompt({
  cities = [],
  onSelect,
  saving = false
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  const [pending, setPending] = useState(false);
  const handleSelect = async city => {
    if (saving) return;
    setPending(true);
    try {
      await onSelect(city);
    } finally {
      setPending(false);
    }
  };
  return <View style={styles.wrap}>
      <View style={styles.headerRow}>
        <Icon name="map-pin" size="sm" color="default" />
        <View style={{
        flex: 1,
        marginLeft: spacing.sm
      }}>
          <Text variant="bodyStrong">Select your city</Text>
          <Text variant="caption" color="secondary">
            Select the city you live in — this makes it easier to find the right worker
          </Text>
        </View>
      </View>
      <Dropdown options={cities} placeholder="Select city" onChange={handleSelect} loading={saving || pending} />
    </View>;
}
const createStyles = colors => StyleSheet.create({
  wrap: {
    backgroundColor: colors.brand.light,
    borderRadius: radii.lg,
    padding: spacing.lg,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md
  }
});