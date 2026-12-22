import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/manrope';
import '../../src/styles.css';
import '../../src/designs.css';
import '../../src/features.css';
import '../../src/glass.css';
import './public.css';
import App from './App.jsx';
import { initBrowserFiles } from '../../src/lib/browserFiles.js';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Photos live in this browser's IndexedDB (separate database from the private app).
initBrowserFiles().catch(() => {});
