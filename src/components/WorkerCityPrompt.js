import React, { useState } from 'react';
import { View, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Text, Icon } from './ui';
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
// Tapping a city saves immediately (no separate confirm step) and the
// parent removes this from the tree once profile.city is set — it does not
// keep re-showing itself.
export default function WorkerCityPrompt({ cities = [], onSelect, saving = false }) {
  const [pending, setPending] = useState(null);

  const handlePress = async (city) => {
    if (saving) return;
    setPending(city);
    try {
      await onSelect(city);
    } finally {
      setPending(null);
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
      <View style={styles.chipRow}>
        {cities.map((city) => {
          const isPending = pending === city;
          return (
            <TouchableOpacity
              key={city}
              style={styles.chip}
              onPress={() => handlePress(city)}
              disabled={saving}
              activeOpacity={0.75}
            >
              {isPending ? (
                <ActivityIndicator size="small" color={colors.brand.dark} />
              ) : (
                <Text variant="label" style={{ color: colors.brand.dark }}>{city}</Text>
              )}
            </TouchableOpacity>
          );
        })}
      </View>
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
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    borderRadius: radii.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface.card,
    borderWidth: 1,
    borderColor: colors.brand.default,
    minWidth: 44,
    alignItems: 'center',
  },
});
