import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text, LoadingState, ErrorState, EmptyState, Skeleton } from '../ui';
import { colors, spacing, radii } from '../../theme/tokens';

export default function SubServiceList({ subServices, loading, error, selectedSubServices, accentColor, tintColor, onToggle, onRetry }) {
  if (loading) {
    // Always neutral gray, regardless of which service is selected — a
    // per-service tinted skeleton (accentColor) made the loading state
    // look like a different, less-polished screen depending on which
    // service the customer picked. Keep loading states visually
    // consistent across the whole app.
    return <Skeleton variant="listItem" count={3} />;
  }

  if (error) {
    return (
      <ErrorState
        fullScreen={false}
        message="Yeh services load nahi ho sakin"
        onRetry={onRetry}
      />
    );
  }

  if (subServices.length === 0) {
    return (
      <EmptyState
        fullScreen={false}
        icon="clipboard"
        title="Koi service nahi mili"
        desc="Admin se contact karein"
      />
    );
  }

  return (
    <>
      {subServices.map(s => {
        const isChecked = selectedSubServices.some(sel => sel.id === s.id);
        return (
          <TouchableOpacity
            key={s.id}
            style={[
              styles.card,
              isChecked && { borderColor: accentColor, backgroundColor: tintColor },
            ]}
            onPress={() => onToggle(s)}
          >
            <View style={[styles.checkbox, isChecked && { backgroundColor: accentColor, borderColor: accentColor }]}>
              {isChecked && <Text style={{ color: colors.text.inverse, fontSize: 12, fontWeight: '800' }}>✓</Text>}
            </View>
            <View style={{ flex: 1 }}>
              <View style={styles.nameRow}>
                <Text variant="bodyStrong" style={isChecked && { color: accentColor }}>{s.name}</Text>
                {s.is_general_visit && (
                  <View style={styles.defaultTag}>
                    <Text style={{ fontSize: 9, fontWeight: '800', color: colors.text.secondary }}>DEFAULT</Text>
                  </View>
                )}
              </View>
              {s.description ? (
                <Text variant="caption" color="secondary">{s.description}</Text>
              ) : null}
            </View>
            <Text variant="bodyStrong" style={{ color: accentColor }}>Rs. {s.price}</Text>
          </TouchableOpacity>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.surface.card, borderRadius: radii.md, padding: spacing.md,
    borderWidth: 1.5, borderColor: colors.surface.border, marginBottom: spacing.sm,
  },
  checkbox: {
    width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: colors.surface.border,
    alignItems: 'center', justifyContent: 'center',
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  defaultTag: { backgroundColor: colors.surface.cardAlt, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 2 },
  emptyCard: { alignItems: 'center', paddingVertical: spacing.xxl },
});
