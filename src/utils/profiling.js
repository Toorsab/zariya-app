// why-did-you-render profiling setup
// Only enable in development (not production)
let track;

if (__DEV__) {
  const whyDidYouRender = require('@welldone-software/why-did-you-render');
  const React = require('react');

  whyDidYouRender(React, {
    trackAllPureComponents: true,
    trackHooks: true,
    logOnDifferentValues: true,
    hotReloadBufferMs: 500,
    collapseGroups: true,
    includeHooks: [
      'useState', 'useReducer', 'useContext', 'useEffect',
      'useLayoutEffect', 'useMemo', 'useCallback',
    ],
    onlyLogs: true,
  });

  track = (Component, name) => {
    if (__DEV__) {
      Component.whyDidYouRender = true;
      Component.displayName = name;
    }
    return Component;
  };

  console.log('[why-did-you-render] Profiling enabled — check console for re-render logs');
} else {
  track = (Component) => Component;
}

export { track };