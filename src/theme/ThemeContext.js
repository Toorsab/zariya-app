// ─────────────────────────────────────────────────────────────────────────
// Theme (Light / Dark / System) — persisted user choice, defaults to the
// device's OS setting.
//
// Usage:
//   const { colors, elevation, isDark, mode, setMode } = useTheme();
//   const colors = useThemeColors();       // shorthand when you only need colors
//
// Wrap the app once in <ThemeProvider> (see App.js) — every screen/
// component then reads `colors`/`elevation` from this context instead of
// the frozen static export in theme/tokens.js, so switching mode actually
// re-renders every consumer with the new palette.
// ─────────────────────────────────────────────────────────────────────────
import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { lightColors, darkColors, getElevation } from './palettes';
import { useBranding } from '../context/BrandingProvider';

const STORAGE_KEY = 'zariya_theme_mode'; // 'light' | 'dark' | 'system'

export const ThemeContext = createContext({
  mode: 'system',
  setMode: () => {},
  isDark: false,
  colors: lightColors,
  elevation: getElevation(lightColors),
});

export function ThemeProvider({ children }) {
  const systemScheme = useColorScheme(); // 'light' | 'dark' | null
  const [mode, setModeState] = useState('system');
  const branding = useBranding();

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if (cancelled) return;
        if (saved === 'light' || saved === 'dark' || saved === 'system') setModeState(saved);
      })
      .catch(() => {
        // no saved preference / storage unavailable — fall back to 'system' silently
      });
    return () => { cancelled = true; };
  }, []);

  const setMode = useCallback((next) => {
    setModeState(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {});
  }, []);

  const isDark = mode === 'system' ? systemScheme === 'dark' : mode === 'dark';
  const basePalette = isDark ? darkColors : lightColors;

  // Admin-panel brand color override (Branding tab), live — no rebuild.
  // Only the main accent (brand.default) is overridden: brand.light/dark
  // are hand-picked contrast shades per palette (see palettes.js) and
  // deriving correct light/dark tints from an arbitrary admin-entered hex
  // reliably needs real color math, which isn't worth the risk of an
  // unreadable badge/button for a "nice to have" shade variant. Basic hex
  // validation so a stray typo in the admin panel can't break every button
  // in the app.
  const isValidHex = /^#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{3})$/.test(branding.primaryColor || '');
  const colors = useMemo(() => {
    if (!isValidHex) return basePalette;
    return { ...basePalette, brand: { ...basePalette.brand, default: branding.primaryColor } };
  }, [basePalette, isValidHex, branding.primaryColor]);

  const elevation = useMemo(() => getElevation(colors), [colors]);

  const value = useMemo(
    () => ({ mode, setMode, isDark, colors, elevation }),
    [mode, setMode, isDark, colors, elevation]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}

export function useThemeColors() {
  return useContext(ThemeContext).colors;
}
