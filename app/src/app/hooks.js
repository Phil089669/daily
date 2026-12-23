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
    return whenIdle(() => {
      void prefetchSettingsView();
    });
  }, [active]);
}
