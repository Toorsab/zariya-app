// ─────────────────────────────────────────────────────────────────────────
// Zariya Design Tokens
//
// These are NOT new invented colors. They're the actual dominant colors
// already used across the app (extracted via grep across every screen
// file — #F5A623 alone appears 131 times, #1C1C2E 103 times, etc.) —
// this file just gives them names and a single source of truth instead
// of 54 scattered raw hex literals with no relationship to each other.
//
// Usage: import { colors, spacing, typography, radii } from '@/theme/tokens';
// ─────────────────────────────────────────────────────────────────────────
import { Platform } from 'react-native';

export const colors = {
  // Brand — the amber accent used everywhere for primary actions
  brand: {
    default: '#F5A623',   // primary CTA color (was raw #F5A623 everywhere)
    dark: '#D4851A',      // pressed/active state (was raw #D4851A)
    light: '#FEF3DC',     // tint background behind badges/highlights
    whatsapp: '#25D366',  // WhatsApp support CTAs — locked to their brand green, not app-themeable
    facebook: '#1877F2',  // "Continue with Facebook" — locked to their brand blue
  },

  // Text — dark-navy scale, not pure black (matches existing app tone)
  text: {
    primary: '#1C1C2E',   // main body text, headings
    secondary: '#6B6980', // supporting/meta text (timestamps, labels)
    muted: '#A09DB0',     // placeholders, disabled text
    inverse: '#FFFFFF',   // text on dark/brand backgrounds
    invertedSecondary: '#D8D6E0', // softer body text on dark cards (bio/review copy)
    onBrand: '#1A1400',        // dark text/icons on an amber-colored surface (chat "mine" bubble, send button)
    onBrandMuted: '#5C4A00',   // muted variant of onBrand, for timestamps on amber surfaces
  },

  // Surfaces
  surface: {
    background: '#F7F6F2', // app background (light, warm off-white)
    card: '#FFFFFF',
    cardAlt: '#F0EEE8',     // secondary card / input background
    border: '#EEECEA',
    dark: '#1C1C2E',        // dark surfaces (e.g. chat screen background)
    darkAlt: '#26263A',
    darkBg: '#0A0A0A',      // full-dark screen background (was raw #0A0A0A in WorkerProfileScreen)
    darkCard: '#141422',    // card/hero surface on a dark screen (was raw #141422)
  },

  // Semantic — status colors, each with a light "tint" for badge backgrounds
  semantic: {
    success: '#22C55E',
    successLight: '#DCFCE7',
    successDark: '#166534',   // darker text-safe green for copy on a successLight background
    danger: '#EF4444',
    dangerLight: '#FEE2E2',
    warning: '#F97316',
    warningLight: '#FEF9C3',
    warningDark: '#92400E',    // darker text-safe amber for copy on a warningLight background
    info: '#3B82F6',
    infoLight: '#DBEAFE',
    scheduled: '#4338CA',      // new this session — the queued-booking indigo
    scheduledLight: '#E0E7FF',
    purple: '#8B5CF6',         // the "worker arrived" status indicator
    purpleLight: '#EDE9FE',
  },
};

// 4px base unit — every spacing value in the app should trace back to
// this scale instead of arbitrary numbers like 13, 18, 22.
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

export const radii = {
  sm: 6,
  md: 10,
  lg: 14,
  xl: 20,
  pill: 999,
};

// Elevation — two levels only. Most surfaces should be flat (border, no
// shadow); "raised" is reserved for things that need to visually float
// (active tracking cards, modals, the odd hero card). Audit found ad-hoc
// shadowOpacity values from 0.06 to 0.35 scattered across screens with no
// system behind them — this collapses that down to two named looks.
export const elevation = {
  none: {},
  flat: {
    borderWidth: 1,
    borderColor: '#EEECEA', // = surface.border
  },
  raised: Platform.select({
    ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.08, shadowRadius: 10 },
    android: { elevation: 3 },
    default: {},
  }),
};

// Icon sizes — a small fixed scale so icons never end up at odd sizes like
// 17 or 19 next to each other in the same row.
export const iconSizes = {
  xs: 14,
  sm: 18,
  md: 22,
  lg: 28,
  xl: 36,
};

// Fixed control heights — audit found buttons/inputs ranging 42–56px with
// no relationship to each other across screens. These are the sanctioned
// heights; Button/Input read from here instead of hand-picked padding.
export const controlHeights = {
  sm: 36,
  md: 46,
  lg: 52,
};

export const avatarSizes = {
  xs: 28,
  sm: 36,
  md: 44,
  lg: 56,
  xl: 88,
};

// Standard row height for simple list rows (ProfileRow, ListItem, settings
// rows) so they line up regardless of which screen they appear on.
export const rowHeight = 56;

// Motion — every screen currently picks its own duration (180, 220, 250,
// 300...) for what is functionally the same interaction. Keep animation
// fast and purposeful; never used for decoration.
export const motion = {
  fast: 150,   // micro-feedback: press states, toggle flips
  base: 220,   // default: fades, toasts, small transitions
  slow: 300,   // sheets/modals sliding in, larger surface changes
};

// A real type scale — every screen currently picks its own font sizes
// (13, 14, 15, 16, 18, 22, 24...) with no relationship between them.
export const typography = {
  h1: { fontSize: 28, fontWeight: '800', lineHeight: 34 },
  h2: { fontSize: 22, fontWeight: '700', lineHeight: 28 },
  h3: { fontSize: 18, fontWeight: '700', lineHeight: 24 },
  body: { fontSize: 15, fontWeight: '400', lineHeight: 21 },
  bodyStrong: { fontSize: 15, fontWeight: '600', lineHeight: 21 },
  caption: { fontSize: 12, fontWeight: '500', lineHeight: 16 },
  label: { fontSize: 13, fontWeight: '600', lineHeight: 17 },
};

export default { colors, spacing, radii, typography, elevation, iconSizes, controlHeights, avatarSizes, rowHeight, motion };
