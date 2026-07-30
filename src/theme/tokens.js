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

export default { colors, spacing, radii, typography };
