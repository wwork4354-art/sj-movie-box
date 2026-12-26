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
