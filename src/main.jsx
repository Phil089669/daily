import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/manrope';
import './styles.css';
import './designs.css';
import './features.css';
import './glass.css';
import App from './App.jsx';
import { initBrowserFiles } from './lib/browserFiles.js';
import { STATIC_HOSTED } from './lib/runtime.js';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if (STATIC_HOSTED) {
  // Photos live in IndexedDB. Load them in the background: a slow or blocked
  // database must never delay the start. Open learning views refresh when ready.
  initBrowserFiles().catch(() => {});
}
