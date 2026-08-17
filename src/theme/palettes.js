// ─────────────────────────────────────────────────────────────────────────
// Light & Dark palettes
//
// `lightColors` is exactly the color set the app already shipped with
// (unchanged) — this guarantees Light mode looks pixel-identical to how
// the app already looked before dark mode existed. `darkColors` mirrors
// the same shape (every key that exists in one exists in the other) so any
// component can switch between them without missing a token.
//
// Roles that are tied to a surface that's ALWAYS dark by design (chat
// screen, the worker profile hero, header bars) — surface.dark/darkAlt/
// darkBg/darkCard and text.inverse/onBrand/onBrandMuted — intentionally
// stay the same in both palettes, since those elements don't flip with
// the theme (they're dark on purpose in light mode too).
// ─────────────────────────────────────────────────────────────────────────
import { Platform } from 'react-native';

export const lightColors = {
  brand: {
    default: '#F5A623',
    dark: '#D4851A',
    light: '#FEF3DC',
    whatsapp: '#25D366',
  },
  text: {
    primary: '#1C1C2E',
    secondary: '#6B6980',
    muted: '#A09DB0',
    inverse: '#FFFFFF',
    invertedSecondary: '#D8D6E0',
    onBrand: '#1A1400',
    onBrandMuted: '#5C4A00',
  },
  surface: {
    background: '#F7F6F2',
    card: '#FFFFFF',
    cardAlt: '#F0EEE8',
    border: '#EEECEA',
    dark: '#1C1C2E',
    darkAlt: '#26263A',
    darkBg: '#0A0A0A',
    darkCard: '#141422',
  },
  semantic: {
    success: '#22C55E',
    successLight: '#DCFCE7',
    successDark: '#166534',
    danger: '#EF4444',
    dangerLight: '#FEE2E2',
    warning: '#F97316',
    warningLight: '#FEF9C3',
    warningDark: '#92400E',
    info: '#3B82F6',
    infoLight: '#DBEAFE',
    scheduled: '#4338CA',
    scheduledLight: '#E0E7FF',
    purple: '#8B5CF6',
    purpleLight: '#EDE9FE',
  },
};

export const darkColors = {
  brand: {
    default: '#F5A623',
    dark: '#D4851A',
    // was a near-white tint (for badges on a light card) — in dark mode a
    // dark amber tint reads correctly against a near-black card instead.
    light: '#3A2A0E',
    whatsapp: '#25D366',
  },
  text: {
    primary: '#F2F1F7',
    secondary: '#A8A6B8',
    muted: '#6E6C80',
    inverse: '#FFFFFF',
    invertedSecondary: '#D8D6E0',
    onBrand: '#1A1400',
    onBrandMuted: '#5C4A00',
  },
  surface: {
    background: '#121218',
    card: '#1C1C2E',
    cardAlt: '#242438',
    border: '#33334A',
    dark: '#1C1C2E',
    darkAlt: '#26263A',
    darkBg: '#0A0A0A',
    darkCard: '#141422',
  },
  semantic: {
    success: '#22C55E',
    successLight: '#123321',
    successDark: '#86EFAC',
    danger: '#EF4444',
    dangerLight: '#3B1519',
    warning: '#F97316',
    warningLight: '#3A2410',
    warningDark: '#FDBA74',
    info: '#3B82F6',
    infoLight: '#14213D',
    scheduled: '#818CF8',
    scheduledLight: '#211E4B',
    purple: '#8B5CF6',
    purpleLight: '#271B42',
  },
};

// elevation.flat's borderColor tracks the active theme's surface.border —
// this factory is called with whichever palette is active so the "flat"
// card style always uses a border that's actually visible against that
// theme's background instead of a hardcoded light-mode gray.
export const getElevation = (colors) => ({
  none: {},
  flat: {
    borderWidth: 1,
    borderColor: colors.surface.border,
  },
  raised: Platform.select({
    ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.08, shadowRadius: 10 },
    android: { elevation: 3 },
    default: {},
  }),
});
