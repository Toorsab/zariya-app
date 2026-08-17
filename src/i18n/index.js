import { useMemo } from 'react';
import * as Localization from 'expo-localization';
import urTranslations from './ur.json';

// Supported locales
export const SUPPORTED_LOCALES = ['ur', 'en'];
export const DEFAULT_LOCALE = 'ur';

// Translation cache
const translationCache = new Map();

// Load translations for a locale
function loadTranslations(locale) {
  if (translationCache.has(locale)) {
    return translationCache.get(locale);
  }

  let translations;
  switch (locale) {
    case 'ur':
      translations = urTranslations;
      break;
    case 'en':
      // English fallback - could be a separate file later
      translations = {};
      break;
    default:
      translations = urTranslations;
  }

  translationCache.set(locale, translations);
  return translations;
}

// Get nested translation by key path (e.g., 'auth.loginTitle')
function getNestedTranslation(translations, keyPath) {
  const keys = keyPath.split('.');
  let result = translations;

  for (const key of keys) {
    if (result && typeof result === 'object' && key in result) {
      result = result[key];
    } else {
      return null;
    }
  }

  return typeof result === 'string' ? result : null;
}

// Main translation function
export function t(keyPath, locale = DEFAULT_LOCALE, params = {}) {
  const translations = loadTranslations(locale);
  let translation = getNestedTranslation(translations, keyPath);

  // BUG FIX: 'en' has no real content yet (translations = {} above), so on
  // any device whose language is set to English, every single t() call
  // used to fall straight through to "translation = keyPath" below —
  // which is exactly why raw strings like "auth.loginTitle" were showing
  // up on screen instead of actual text. Fall back to the default locale
  // (which has real content) before giving up and showing the raw key.
  if (!translation && locale !== DEFAULT_LOCALE) {
    translation = getNestedTranslation(loadTranslations(DEFAULT_LOCALE), keyPath);
  }

  // Fallback to key if translation not found
  if (!translation) {
    console.warn(`[i18n] Missing translation for key: ${keyPath} (locale: ${locale})`);
    translation = keyPath;
  }

  // Replace parameters in translation (e.g., {name} -> "John")
  return translation.replace(/\{(\w+)\}/g, (match, param) => {
    return params[param] !== undefined ? String(params[param]) : match;
  });
}

// React hook for translations
export function useTranslation(locale) {
  // Use device locale if not specified
  const resolvedLocale = useMemo(() => {
    if (locale) return locale;
    const deviceLocale = Localization.getLocales()[0]?.languageCode || 'ur';
    return SUPPORTED_LOCALES.includes(deviceLocale) ? deviceLocale : DEFAULT_LOCALE;
  }, [locale]);

  const translate = useMemo(() => (keyPath, params) => t(keyPath, resolvedLocale, params), [resolvedLocale]);

  return {
    t: translate,
    locale: resolvedLocale,
    isRTL: resolvedLocale === 'ur', // Urdu is RTL in native script, but we use Roman Urdu (LTR)
  };
}

// Helper to get all translations for a namespace (e.g., all auth strings)
export function getNamespace(namespace, locale = DEFAULT_LOCALE) {
  const translations = loadTranslations(locale);
  return translations[namespace] || {};
}

// Helper to change locale at runtime (for language switcher)
export function setLocale(newLocale) {
  if (SUPPORTED_LOCALES.includes(newLocale)) {
    // Clear cache to force reload
    translationCache.clear();
    return true;
  }
  return false;
}

export default {
  t,
  useTranslation,
  getNamespace,
  setLocale,
  SUPPORTED_LOCALES,
  DEFAULT_LOCALE,
};