import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/manrope';
import './styles.css';
import './designs.css';
import './features.css';
import './glass.css';
import './ai.css';
import './learn.css';
import './trading.css';
import App from './App.jsx';
import { initBrowserFiles } from './lib/browserFiles.js';
import { STATIC_HOSTED } from './lib/runtime.js';

async function boot() {
  if (STATIC_HOSTED) {
    // Load locally stored photos before the first render so previews appear
    // immediately after a reload. A slow or blocked database must not stop the app.
    try {
      await Promise.race([initBrowserFiles(), new Promise((resolve) => setTimeout(resolve, 1500))]);
    } catch {
      // ignore; photos still work during this session
    }
  }
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

boot();
