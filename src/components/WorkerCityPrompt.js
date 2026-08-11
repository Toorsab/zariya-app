import React, { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Text, Icon, Dropdown } from './ui';
import { colors, spacing, radii } from '../theme/tokens';

// WorkerCityPrompt — shown near the top of WorkerHomeScreen when a worker's
// profile has no city set. Deliberately NOT a modal/bottom-sheet: it reads
// as part of the dashboard itself (an onboarding requirement banner), like
// "verify your email" banners in mature apps, rather than blocking the
// worker from seeing their dashboard.
//
// Usage:
//   {!profile?.city && (
//     <WorkerCityPrompt cities={enabledCities} onSelect={handleSaveCity} saving={savingCity} />
//   )}
//
// Picking a city from the dropdown saves immediately (no separate confirm
// step) and the parent removes this from the tree once profile.city is
// set — it does not keep re-showing itself.
export default function WorkerCityPrompt({ cities = [], onSelect, saving = false }) {
  const [pending, setPending] = useState(false);

  const handleSelect = async (city) => {
    if (saving) return;
    setPending(true);
    try {
      await onSelect(city);
    } finally {
      setPending(false);
    }
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.headerRow}>
        <Icon name="map-pin" size="sm" color="default" />
        <View style={{ flex: 1, marginLeft: spacing.sm }}>
          <Text variant="bodyStrong">Apna shehar chunein</Text>
          <Text variant="caption" color="secondary">
            Jis shehar mein aap service dete hain, woh select karein
          </Text>
        </View>
      </View>
      <Dropdown
        options={cities}
        placeholder="Shehar chunein"
        onChange={handleSelect}
        loading={saving || pending}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: colors.brand.light,
    borderRadius: radii.lg,
    padding: spacing.lg,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md },
});
