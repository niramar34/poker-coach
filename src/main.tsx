// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Register the service worker (production builds only) for offline use.
// Wrapped in try/catch: sandboxed/embedded viewers may forbid service workers.
if (import.meta.env.PROD) {
  window.addEventListener('load', () => {
    try {
      if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => { /* offline support unavailable */ });
    } catch { /* ignore */ }
  });
}
