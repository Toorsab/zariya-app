import React, { useState } from 'react';
import { View, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Text, Icon } from './ui';
import { colors, spacing, radii } from '../theme/tokens';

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
// Tapping a city saves immediately (no separate confirm step) and the
// parent removes this from the tree once profile.city is set.
export default function CustomerCityPrompt({ cities = [], onSelect, saving = false }) {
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
            Jis shehar mein aap rehte hain, woh select karein — is se sahi karigar milna asaan ho jata hai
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
