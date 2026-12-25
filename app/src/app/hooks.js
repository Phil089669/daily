import { useEffect } from 'react';
import { prefetchSettingsView } from './lazyViews.js';
import { whenIdle } from './idle.js';

/**
 * Prefetches the settings chunk when the app is idle, so the first click on
 * "Einstellungen" does not wait for the network. Hidden while the intro shows.
 */
export function useSettingsPrefetch(active) {
  useEffect(() => {
    if (!active) return undefined;
    // Runde 26: erst 2,2 s nach dem Start vorladen, damit die erste Anzeige
    // nicht mit dem grossen Einstellungs-Bundle um die Rechenzeit konkurriert.
    return whenIdle(() => {
      void prefetchSettingsView();
    }, { timeout: 8000, fallbackDelay: 2500, delay: 2200 });
  }, [active]);
}
