import React from 'react';
import { View, StyleSheet } from 'react-native';
import Text from './Text';
import Button from './Button';
import { colors, spacing } from '../../theme/tokens';

// Usage: <EmptyState icon="📋" title="Koi booking nahi abhi" />
//        <EmptyState icon="🔍" title="Koi worker nahi mila" desc="Doosri service try karein"
//                     actionLabel="Home Par Jao" onAction={() => navigation.navigate('Home')} />
//
// Standardizes the "API succeeded but returned zero results" state —
// previously each screen hand-rolled its own empty block with different
// icon sizes, copy tone, and spacing.
export default function EmptyState({ icon = '📭', title, desc, actionLabel, onAction, fullScreen = true }) {
  return (
    <View style={fullScreen ? styles.fullScreen : styles.inline}>
      <Text style={styles.icon}>{icon}</Text>
      {!!title && <Text variant="body" style={styles.title}>{title}</Text>}
      {!!desc && <Text variant="caption" color="secondary" style={styles.desc}>{desc}</Text>}
      {!!actionLabel && !!onAction && (
        <Button variant="secondary" fullWidth={false} size="sm" onPress={onAction} style={styles.actionBtn}>
          {actionLabel}
        </Button>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fullScreen: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface.background, padding: spacing.xxl },
  inline: { alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  icon: { fontSize: 44, marginBottom: spacing.md },
  title: { fontWeight: '700', textAlign: 'center', marginBottom: spacing.xs },
  desc: { textAlign: 'center', marginBottom: spacing.lg },
  actionBtn: { paddingHorizontal: spacing.xl },
});
