import React from 'react';
import { Feather } from '@expo/vector-icons';
import { iconSizes } from '../../theme/tokens';

// Usage: <Icon name="chevron-left" />
//        <Icon name="check-circle" size="lg" color="success" />
//        <Icon name="alert-triangle" size={32} color="#FF0000" />
//
// Audit found 317 emoji-as-icon occurrences across 76 files (⚠️ 🔍 📋 ✅ ←
// etc.) used as ad-hoc icons. Emoji render inconsistently across devices/
// OS versions (different stroke weight, different color, different visual
// size at the same fontSize), which is why the app currently looks
// visually "noisy" and inconsistent between screens. Feather gives one
// consistent stroke-based icon set already available via @expo/vector-icons
// (a transitive dependency of `expo`, no new native module required).
//
// `size` accepts a token key ('xs'|'sm'|'md'|'lg'|'xl') or a raw number.
// `color` accepts a token key from colors.text/colors.semantic/colors.brand
// or a raw hex string.
import { useTheme } from "../../theme/ThemeContext";
function resolveColor(color, colors) {
  if (!color) return colors.text.primary;
  if (color.startsWith?.('#')) return color;
  return colors.text[color] || colors.semantic[color] || colors.brand[color] || color;
}
export default function Icon({
  name,
  size = 'md',
  color = 'primary',
  style
}) {
  const { colors } = useTheme();
  const resolvedSize = typeof size === 'number' ? size : iconSizes[size] || iconSizes.md;
  return <Feather name={name} size={resolvedSize} color={resolveColor(color, colors)} style={style} />;
}