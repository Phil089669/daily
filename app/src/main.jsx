import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/manrope';
import './sharedBase.css';
import './publicBase.css';
import './publicContrast.css';
import './publicPolish.css';
import './noInlineStyles.css';
import App from './App.jsx';
import { migrateDayclearStorage } from '../../src/lib/appVariant.js';
import { initBrowserFiles } from '../../src/lib/browserFiles.js';
import { legalRedirectTarget } from './legal.js';
import { applyStoredAppearance } from './publicAppearance.js';
import { isDemoMode } from './demoMode.js';

// When the SPA fallback or an installed app opens a legal path without its
// trailing slash, load the standalone legal page. Those pages need no script.
const legalTarget = legalRedirectTarget(window.location.pathname, window.location.search, window.location.hash);
if (legalTarget) {
  window.location.replace(legalTarget);
} else {
  const startApp = (demo) => {
    applyStoredAppearance();
    createRoot(document.getElementById('root')).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
    // Photos live in this browser's IndexedDB (Dayclear database, migrated once
    // from the old public database; private photos stay in "tagesklar-learn-files").
    // Demo skips the legacy migration so real photo databases stay untouched.
    if (!demo) initBrowserFiles().catch(() => {});
  };

  // Demo („demo=1“) never migrates or opens real keys; it only writes its
  // own seeded demo store. Real users keep the one-time legacy migration.
  const demo = isDemoMode();
  if (demo) {
    import('./demoSession.js')
      .then(({ ensureDemoSeed }) => {
        ensureDemoSeed();
        startApp(true);
      })
      .catch(() => startApp(true));
  } else {
    // One-time data-safe move from the old public keys ("tagesklar.public.*") to
    // the Dayclear keys. Private ("tagesklar.*") data is never touched.
    try {
      migrateDayclearStorage(window.localStorage);
      migrateDayclearStorage(window.sessionStorage, { markLegacyIntro: false });
    } catch {
      // Blocked storage: the app still starts; old keys stay untouched.
    }
    startApp(false);
  }
}
