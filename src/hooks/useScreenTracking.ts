import { useCallback, useEffect, useRef } from 'react';
import { usePostHog } from 'posthog-react-native';

export function useScreenTracking(
  screenName: string,
  properties?: Record<string, any>
) {
  const posthog = usePostHog();
  const mountedAt = useRef(Date.now());
  const loadReported = useRef(false);

  useEffect(() => {
    try {
      posthog?.screen(screenName, properties);
    } catch (_e) {
      // Analytics must never affect the app.
    }
    // Only fire once per mount — screenName/properties changing identity
    // on re-render shouldn't re-fire the screen view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Call once the screen's own loading state finishes — reports how long
  // the screen took to become usable. Guarded so it only ever fires once
  // per mount even if called from multiple effects.
  // Wrapped in useCallback (stable identity across renders) so screens can
  // safely list it in their own useEffect/useCallback dependency arrays
  // without triggering extra re-runs on every render.
  const reportLoaded = useCallback((extra?: Record<string, any>) => {
    if (loadReported.current) return;
    loadReported.current = true;
    try {
      const load_ms = Date.now() - mountedAt.current;
      posthog?.capture('screen_loaded', { screen: screenName, load_ms, ...extra });
    } catch (_e) {}
  }, [posthog, screenName]);

  // General-purpose event capture, same safety wrapper. Also stable for
  // the same reason as reportLoaded above.
  const track = useCallback((eventName: string, eventProperties?: Record<string, any>) => {
    try {
      posthog?.capture(eventName, { screen: screenName, ...eventProperties });
    } catch (_e) {}
  }, [posthog, screenName]);

  return { posthog, track, reportLoaded };
}