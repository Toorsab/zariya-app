// Dynamic Expo config (replaces the old static app.json).
//
// Why this exists: the Mapbox SDK download token is a *secret* (`sk.`-prefixed)
// token, not a public one — it must never be committed to the repo. A static
// app.json can't read environment variables, so we use app.config.js instead,
// which reads MAPBOX_DOWNLOAD_TOKEN from the environment at build time.
//
// Local builds: put MAPBOX_DOWNLOAD_TOKEN=sk.xxx in your .env file (gitignored).
// EAS cloud builds: set it once via
//   eas secret:create --name MAPBOX_DOWNLOAD_TOKEN --value sk.xxx --type string
// EAS automatically injects secrets as env vars during the build — nothing
// else to configure.
//
// NOTE: this must stay a plain (non EXPO_PUBLIC_) env var. EXPO_PUBLIC_*
// vars get bundled into the JS and shipped to every device; this token is
// only needed by the native build tooling and should never end up in the
// app bundle.

// Expo CLI already auto-loads .env files before evaluating this file for
// `expo start` / `expo prebuild` / local `eas build`. This is just a
// fallback for running node directly against this config; safe to skip
// if the `dotenv` package isn't installed.
try {
  require('dotenv').config();
} catch {
  // dotenv not installed — fine, Expo CLI's own .env loading still applies.
}

// ── Branding overrides (admin panel → "Branding" tab) ───────────────────
// scripts/pull-branding-assets.js writes this file (gitignored — it's a
// build-machine-local cache, not source of truth; platform_settings in
// Supabase is) after downloading the admin's current icon/logo into
// ./assets. Run that script before building to pick up the latest name/
// background color too. If it hasn't been run yet, these fall back to the
// original hardcoded values below exactly as before.
const fs = require('fs');
const path = require('path');
let brandingLocal = {};
try {
  brandingLocal = JSON.parse(fs.readFileSync(path.join(__dirname, 'branding.local.json'), 'utf8'));
} catch {
  // not generated yet (or unreadable) — use the hardcoded defaults below
}
const APP_NAME = brandingLocal.name || 'Warkin';
const BRAND_BG = brandingLocal.backgroundColor || '#0A0A0A';

module.exports = {
  expo: {
    name: APP_NAME,
    slug: 'zariya',
    scheme: 'zariya',
    version: '1.0.0',
    orientation: 'portrait',
    icon: './assets/icon.png',
    userInterfaceStyle: 'dark',
    // OTA (expo-updates) — pre-launch is the right window to set this up,
    // before real installs exist to worry about migrating. `fingerprint`
    // (rather than `appVersion`) ties the runtime version to an actual
    // hash of the native code/config, so a JS-only OTA update is only ever
    // offered to a build whose native side it's actually compatible with —
    // no manual version bumping to remember on every native change.
    // Requires the `expo-updates` package (see package.json) — after
    // installing, run `npx expo install --check` once to let Expo pin the
    // exact patch version that matches this SDK.
    runtimeVersion: { policy: 'fingerprint' },
    updates: {
      url: 'https://u.expo.dev/31393b99-fb05-4953-8a83-e386cedee2c5',
    },
    splash: {
      image: './assets/splash.png',
      resizeMode: 'contain',
      backgroundColor: BRAND_BG,
    },
    ios: {
      bundleIdentifier: 'com.zariya.app',
      infoPlist: {
        // Required for expo-av audio recording (chat voice notes) and for
        // react-native-agora (voice/video calls). Without this key, iOS
        // kills the app the moment it tries to request mic access, and
        // App Store review rejects the build outright.
        NSMicrophoneUsageDescription:
          'Warkin ko aapka microphone istemal karne ki ijazat chahiye taake aap voice message bhej sakein ya call kar sakein.',
      },
    },
    android: {
      adaptiveIcon: {
        foregroundImage: './assets/adaptive-icon.png',
        backgroundColor: BRAND_BG,
      },
      package: 'com.zariya.app',
      permissions: [
        'android.permission.RECEIVE_BOOT_COMPLETED',
        'android.permission.VIBRATE',
        'android.permission.CAMERA',
        'android.permission.ACCESS_FINE_LOCATION',
        'android.permission.ACCESS_COARSE_LOCATION',
        'android.permission.RECORD_AUDIO',
        'android.permission.MODIFY_AUDIO_SETTINGS',
      ],
      googleServicesFile: './google-services.json',
    },
    plugins: [
      [
        'expo-notifications',
        {
          icon: './assets/icon.png',
          color: '#F5A623',
        },
      ],
      [
        'expo-image-picker',
        {
          photosPermission:
            'Warkin ko aapki photo library tak rasai chahiye taake aap tasveer lagayein.',
          cameraPermission:
            'Warkin ko aapka camera istemal karne ki ijazat chahiye taake aap selfie le sakein.',
        },
      ],
      [
        'expo-location',
        {
          locationAlwaysAndWhenInUsePermission:
            'Warkin ko aapki location chahiye taake aas paas ke workers dhundh sakein.',
        },
      ],
      [
        'expo-splash-screen',
        {
          image: './assets/splash.png',
          imageWidth: 200,
          resizeMode: 'contain',
          backgroundColor: BRAND_BG,
        },
      ],
      [
        '@rnmapbox/maps',
        {
          RNMapboxMapsDownloadToken: process.env.MAPBOX_DOWNLOAD_TOKEN || '',
        },
      ],
      [
        '@sentry/react-native/expo',
        {
          organization: 'zariya',
          project: 'react-native',
          url: 'https://sentry.io/',
        },
      ],
      'expo-secure-store',
      'expo-localization',
    ],
    extra: {
      eas: {
        projectId: '31393b99-fb05-4953-8a83-e386cedee2c5',
      },
    },
  },
};
