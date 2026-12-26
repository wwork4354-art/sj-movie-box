import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { applyLowMemoryClass } from './utils/devicePerf';

applyLowMemoryClass();

createRoot(document.getElementById('root')!).render(<App />);

// Register Service Worker for offline app-shell caching and 1-click PWA installability
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => {
      // Ignore registration failures in restricted sandboxed previews
    });
  });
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

