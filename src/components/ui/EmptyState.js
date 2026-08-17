import React from 'react';
import { View, StyleSheet } from 'react-native';
import Text from './Text';
import Button from './Button';
import Icon from './Icon';
import { spacing } from '../../theme/tokens';

// Usage: <EmptyState icon="clipboard" title="Koi booking nahi abhi" />
//        <EmptyState icon="search" title="Koi worker nahi mila" desc="Doosri service try karein"
//                     actionLabel="Home Par Jao" onAction={() => navigation.navigate('Home')} />
//
// `icon` is a Feather icon name (see Icon.js) — standardizes the "API
// succeeded but returned zero results" state, which previously each screen
// hand-rolled with a different raw emoji, size, and spacing.
import { useTheme } from "../../theme/ThemeContext";
export default function EmptyState({
  icon = 'inbox',
  title,
  desc,
  actionLabel,
  onAction,
  fullScreen = true
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  return <View style={fullScreen ? styles.fullScreen : styles.inline}>
      <Icon name={icon} size="xl" color="muted" style={styles.icon} />
      {!!title && <Text variant="body" style={styles.title}>{title}</Text>}
      {!!desc && <Text variant="caption" color="secondary" style={styles.desc}>{desc}</Text>}
      {!!actionLabel && !!onAction && <Button variant="secondary" fullWidth={false} size="sm" onPress={onAction} style={styles.actionBtn}>
          {actionLabel}
        </Button>}
    </View>;
}
const createStyles = colors => StyleSheet.create({
  fullScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface.background,
    padding: spacing.xxl
  },
  inline: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl
  },
  icon: {
    marginBottom: spacing.md
  },
  title: {
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: spacing.xs
  },
  desc: {
    textAlign: 'center',
    marginBottom: spacing.lg
  },
  actionBtn: {
    paddingHorizontal: spacing.xl
  }
});