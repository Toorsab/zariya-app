module.exports = function (api) {
  api.cache(true);
  const isProd = process.env.NODE_ENV === 'production';
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      // Strip console.log/warn/info in production for cleaner bundles, but
      // keep console.error — logger.js relies on errors always surfacing in
      // production device logs / future crash-reporting hooks.
      ...(isProd ? [['transform-remove-console', { exclude: ['error'] }]] : []),
    ],
  };
};
