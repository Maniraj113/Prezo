// Standalone website configuration (no product login links exposed on marketing site).
(function () {
  var isLocal =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  var defaults = {
    apiBaseUrl: isLocal
      ? 'http://localhost:3000'
      : 'https://prezo-app-1093797978925.asia-south1.run.app',
  };

  window.PREZO_SITE_CONFIG = Object.assign(defaults, window.PREZO_SITE_CONFIG || {});
})();
