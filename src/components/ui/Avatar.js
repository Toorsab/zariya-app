import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Image } from './Image';
import Text from './Text';
import Icon from './Icon';
import { avatarSizes } from '../../theme/tokens';

// Usage: <Avatar uri={worker.avatar_url} size="md" />
//        <Avatar name="Ahmed Khan" size="lg" />        — initials fallback
//        <Avatar size="sm" />                           — icon fallback
//
// Audit found circular-avatar patterns duplicated with different sizes
// (28/36/40/44/48/56/64...) across WorkerListItem, ProfileHero,
// CustomerSidebar, MessageBubble, etc. This fixes the size scale to five
// named steps and gives every avatar the same fallback behavior instead of
// each screen writing its own placeholder.
import { useTheme } from "../../theme/ThemeContext";
export default function Avatar({
  uri,
  name,
  size = 'md',
  style
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  const px = typeof size === 'number' ? size : avatarSizes[size] || avatarSizes.md;
  const dim = {
    width: px,
    height: px,
    borderRadius: px / 2
  };
  if (uri) {
    return <Image source={{
      uri
    }} style={[styles.base, dim, style]} />;
  }
  if (name) {
    const initials = name.trim().split(/\s+/).slice(0, 2).map(w => w[0]?.toUpperCase()).join('');
    return <View style={[styles.base, styles.fallback, dim, style]}>
        <Text style={{
        color: colors.brand.dark,
        fontWeight: '700',
        fontSize: Math.max(12, px * 0.36)
      }}>
          {initials}
        </Text>
      </View>;
  }
  return <View style={[styles.base, styles.fallback, dim, style]}>
      <Icon name="user" size={Math.round(px * 0.5)} color="muted" />
    </View>;
}
const createStyles = colors => StyleSheet.create({
  base: {
    overflow: 'hidden'
  },
  fallback: {
    backgroundColor: colors.brand.light,
    alignItems: 'center',
    justifyContent: 'center'
  }
});