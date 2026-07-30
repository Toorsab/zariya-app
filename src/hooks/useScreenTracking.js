import { useEffect, useRef } from 'react';
import { usePostHog } from 'posthog-react-native';

// ── Analytics — manual tracking only ────────────────────────────────────────
// App.js deliberately sets `captureScreens: false` on PostHogProvider
// (autocapture screen-tracking previously crashed the app on open, since
// PostHogProvider sits outside NavigationContainer). This hook is the
// "manual posthog.screen() calls" alternative App.js's own comment already
// names as the intended follow-up — nothing here touches that config.
//
// Every posthog call is wrapped in try/catch. Analytics failing (network
// down, PostHog SDK internal error, etc.) must never surface to the user
// or affect app behavior — silently swallowing here is intentional, not
// an oversight.
//
// Usage:
//   const { track, reportLoaded } = useScreenTracking('Home', { role: 'customer' });
//   ...
//   useEffect(() => { if (!loading) reportLoaded(); }, [loading]);
//   ...
//   track('worker_selected', { worker_id: worker.id });
export function useScreenTracking(screenName, properties) {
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
  const reportLoaded = (extra) => {
    if (loadReported.current) return;
    loadReported.current = true;
    try {
      const load_ms = Date.now() - mountedAt.current;
      posthog?.capture('screen_loaded', { screen: screenName, load_ms, ...extra });
    } catch (_e) {}
  };

  // General-purpose event capture, same safety wrapper.
  const track = (eventName, eventProperties) => {
    try {
      posthog?.capture(eventName, { screen: screenName, ...eventProperties });
    } catch (_e) {}
  };

  return { posthog, track, reportLoaded };
}
