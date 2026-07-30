// Lets components that are NOT screens inside the navigator (like the
// global CustomerSidebar overlay) still trigger navigation — e.g. tapping
// "Request History" in the sidebar needs to navigate('Bookings') even
// though the sidebar itself isn't a Stack.Screen.
import { createNavigationContainerRef } from '@react-navigation/native';

export const navigationRef = createNavigationContainerRef();

export function navigate(name, params) {
  if (navigationRef.isReady()) {
    navigationRef.navigate(name, params);
  }
}

// Used by screen-level ErrorBoundary fallbacks so a crashed screen can offer
// a way back to the previous screen instead of only a same-screen retry
// (which would just re-render the same crash if it's caused by bad
// route params rather than a transient glitch). No-ops safely if there's
// nowhere to go back to.
export function goBack() {
  if (navigationRef.isReady() && navigationRef.canGoBack()) {
    navigationRef.goBack();
  }
}
