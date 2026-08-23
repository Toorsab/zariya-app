// ─────────────────────────────────────────────────────────────────────────
// Branding — admin panel → "Branding" tab, live (no rebuild) pieces only.
//
// Fetches once at app startup (in parallel with everything else booting —
// nothing blocks on this) and exposes whatever the admin has set:
//   logoUrl        → in-app wordmark (AuthLogo, BrandSplash)
//   primaryColor   → accent color override (see ThemeContext.js, which
//                     merges this into colors.brand.default)
//   appName        → display text where the app name is shown in-app
//                     (native app name/label needs a rebuild — see
//                     scripts/pull-branding-assets.js)
//
// Anything blank (not set by admin) means "use the bundled default" —
// every consumer already falls back to its local asset/token, so a
// freshly-migrated DB with empty branding_* rows changes nothing.
//
// Deliberately NOT included here: branding_icon_url (branding_bg_color IS
// included, purely because it doubles as the in-app BrandSplash
// background). App icon / native splash / Android adaptive icon are
// compiled into the native binary and can only change via
// scripts/pull-branding-assets.js + a new build — see that script's
// header comment and DEPLOYMENT.md.
// ─────────────────────────────────────────────────────────────────────────
import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { fetchPlatformSettings } from '../lib/settings';

const BrandingContext = createContext({
  logoUrl: '',
  primaryColor: '',
  bgColor: '',
  appName: '',
  loading: true,
  refresh: () => {},
});

export function BrandingProvider({ children }) {
  const [branding, setBranding] = useState({
    logoUrl: '',
    primaryColor: '',
    bgColor: '',
    appName: '',
    loading: true,
  });

  const load = useCallback(async (forceRefresh = false) => {
    const settings = await fetchPlatformSettings(forceRefresh);
    setBranding({
      logoUrl: settings.branding_logo_url || '',
      primaryColor: settings.branding_primary_color || '',
      bgColor: settings.branding_bg_color || '',
      appName: settings.branding_app_name || '',
      loading: false,
    });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = useCallback(() => load(true), [load]);

  return (
    <BrandingContext.Provider value={{ ...branding, refresh }}>
      {children}
    </BrandingContext.Provider>
  );
}

export function useBranding() {
  return useContext(BrandingContext);
}
