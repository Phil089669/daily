import { useRef, useState } from 'react';

/**
 * Leaves the demo once: removes every demo key/database and navigates to the
 * regular app without "?demo=1". If clearing fails, the button is usable again.
 */
export function useDemoExit() {
  const [exiting, setExiting] = useState(false);
  const busyRef = useRef(false);

  const exit = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setExiting(true);
    try {
      const { exitDemo } = await import('./demoSession.js');
      await exitDemo();
    } catch {
      busyRef.current = false;
      setExiting(false);
    }
  };

  return { exiting, exit };
}
