#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────
// Pull Branding Assets
// ─────────────────────────────────────────────────────────────────────────
// Admin panel → "Branding" tab lets Toor set the app icon, logo, and brand
// color live (no rebuild needed for anything EXCEPT the icon/native splash
// screen — those two are baked into the compiled native binary, so Android/
// iOS can only pick up a new one from a fresh build).
//
// This script is the bridge: run it once before every `eas build`/
// `expo prebuild` to sync whatever the admin last saved into the local
// ./assets files that app.config.js actually points at. Nothing here talks
// to the network at build time itself — this script is the ONLY network
// call, run manually/CI-side, so `eas build` stays deterministic and works
// even on a build machine with restricted egress.
//
// Usage:
//   node scripts/pull-branding-assets.js
//   npm run pull-branding
//
// Then build & submit as usual:
//   eas build -p android --profile preview
//   eas submit -p android
//
// Requires EXPO_PUBLIC_SUPABASE_URL + EXPO_PUBLIC_SUPABASE_ANON_KEY — same
// two values the app itself uses (see .env / .env.example). Read here with
// a tiny hand-rolled .env parser instead of the `dotenv` package so this
// script has zero extra dependencies to install.
// ─────────────────────────────────────────────────────────────────────────
const fs = require('fs');
const path = require('path');
const https = require('https');

const ROOT = path.join(__dirname, '..');
const ASSETS_DIR = path.join(ROOT, 'assets');
const BRANDING_LOCAL_JSON = path.join(ROOT, 'branding.local.json');

function loadDotEnv() {
  const envPath = path.join(ROOT, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    // strip surrounding quotes if present
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

function httpGetJson(url, headers) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers }, (res) => {
      if (res.statusCode < 200 || res.statusCode >= 300) {
        reject(new Error(`GET ${url} -> ${res.statusCode}`));
        res.resume();
        return;
      }
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        try { resolve(JSON.parse(body)); } catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}

function downloadFile(url, destPath) {
  return new Promise((resolve, reject) => {
    const request = https.get(url, (res) => {
      // Follow one redirect (Supabase Storage public URLs sometimes 302 to
      // a signed CDN URL).
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        downloadFile(res.headers.location, destPath).then(resolve, reject);
        return;
      }
      if (res.statusCode < 200 || res.statusCode >= 300) {
        reject(new Error(`GET ${url} -> ${res.statusCode}`));
        res.resume();
        return;
      }
      const file = fs.createWriteStream(destPath);
      res.pipe(file);
      file.on('finish', () => file.close(() => resolve()));
      file.on('error', reject);
    });
    request.on('error', reject);
  });
}

async function main() {
  loadDotEnv();
  const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    console.error(
      '✗ EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY not found (checked process.env and .env).\n' +
      '  Nothing was changed — existing assets/*.png are untouched.'
    );
    process.exit(1);
  }

  console.log('→ Fetching branding settings from platform_settings…');
  let rows;
  try {
    rows = await httpGetJson(
      `${SUPABASE_URL}/rest/v1/platform_settings?select=setting_key,setting_value&setting_key=like.branding_*`,
      { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` }
    );
  } catch (e) {
    console.error('✗ Could not reach Supabase:', e.message);
    console.error('  Nothing was changed — existing assets/*.png are untouched.');
    process.exit(1);
  }

  const branding = {};
  for (const row of rows || []) {
    if (row.setting_key) branding[row.setting_key] = row.setting_value;
  }

  let changed = false;

  // Square mark → app icon + Android adaptive icon foreground.
  if (branding.branding_icon_url) {
    console.log('→ Downloading branding_icon_url → assets/icon.png, assets/adaptive-icon.png');
    await downloadFile(branding.branding_icon_url, path.join(ASSETS_DIR, 'icon.png'));
    await downloadFile(branding.branding_icon_url, path.join(ASSETS_DIR, 'adaptive-icon.png'));
    changed = true;
  } else {
    console.log('  (no branding_icon_url set — keeping current assets/icon.png)');
  }

  // Wordmark/logo → native splash source (expo-splash-screen centers this
  // on backgroundColor itself, same as the in-app BrandSplash treatment).
  if (branding.branding_logo_url) {
    console.log('→ Downloading branding_logo_url → assets/splash.png');
    await downloadFile(branding.branding_logo_url, path.join(ASSETS_DIR, 'splash.png'));
    changed = true;
  } else {
    console.log('  (no branding_logo_url set — keeping current assets/splash.png)');
  }

  // app.config.js reads this (falls back to hardcoded defaults if absent)
  // for the app display name + splash/adaptive-icon background color.
  const localConfig = {
    name: branding.branding_app_name || undefined,
    backgroundColor: branding.branding_bg_color || undefined,
  };
  fs.writeFileSync(BRANDING_LOCAL_JSON, JSON.stringify(localConfig, null, 2) + '\n');
  console.log(`→ Wrote ${path.relative(ROOT, BRANDING_LOCAL_JSON)}`);

  console.log('');
  if (changed) {
    console.log('✓ Branding assets synced. Next steps:');
    console.log('    eas build -p android --profile preview');
    console.log('    eas submit -p android');
    console.log('  (icon/splash changes only take effect after this new build is installed.)');
  } else {
    console.log('✓ No image assets were set in the admin panel yet — nothing downloaded.');
    console.log('  App name/background color (if set) were still written to branding.local.json.');
  }
}

main();
