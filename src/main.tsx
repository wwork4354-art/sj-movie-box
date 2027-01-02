import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { applyLowMemoryClass } from './utils/devicePerf';

applyLowMemoryClass();

createRoot(document.getElementById('root')!).render(<App />);

// Register Service Worker for offline app-shell caching and 1-click PWA installability (production only).
// In dev mode, unregister any previously installed SW so stale cached Vite dep chunks never split React.
if ('serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    window.addEventListener('load', () => {
      void navigator.serviceWorker.register('/sw.js').catch(() => {
        // Ignore registration failures in restricted sandboxed previews
      });
    });
  } else {
    void navigator.serviceWorker.getRegistrations().then((regs) => {
      for (const reg of regs) {
        void reg.unregister();
      }
    });
    if ('caches' in window) {
      void caches.keys().then((keys) => {
        for (const key of keys) {
          if (key.startsWith('sj-movie-box-')) {
            void caches.delete(key);
          }
        }
      });
    }
  }
}

// Console Self-XSS & Anti-Scam Shield
if (typeof window !== 'undefined' && typeof console !== 'undefined') {
  console.log(
    '%cSTOP! SJ Movie Box Security Shield',
    'color:#ef4444;font-size:22px;font-weight:bold;'
  );
  console.log(
    '%cVerified Official App • 100% Free Access. Never paste unknown code here or share your password, OTP, or API keys with anyone.',
    'color:#a1a1aa;font-size:13px;'
  );
}

