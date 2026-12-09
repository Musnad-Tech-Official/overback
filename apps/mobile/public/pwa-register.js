// The browser owns install promotion and consent. Never intercept beforeinstallprompt.
if (window.isSecureContext && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/pwa-worker.js', { scope: '/' })
    .catch(error => console.warn('PWA worker registration failed', error));
}
