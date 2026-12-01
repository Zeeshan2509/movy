import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {DownloadProvider} from './context/DownloadContext.tsx';
import App from './App.tsx';
import './index.css';

const FRESH_INIT_FLAG = 'shaniflix_fresh_init_v1';

try {
  if (!window.localStorage.getItem(FRESH_INIT_FLAG)) {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (
        key &&
        (key === 'app_search_history' ||
          key === 'app-episodes-view' ||
          key.startsWith('moviesx_') ||
          key.startsWith('movy_'))
      ) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      window.localStorage.removeItem(key);
    }
    window.localStorage.setItem(FRESH_INIT_FLAG, '1');
  }
} catch {
  // Ignore restricted WebView storage errors
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DownloadProvider>
      <App />
    </DownloadProvider>
  </StrictMode>,
);
