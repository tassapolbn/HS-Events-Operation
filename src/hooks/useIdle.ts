import { useEffect, useState } from 'react';

const INPUTS = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'] as const;

/** True once nobody has touched the mouse, the screen or a key for a while */
export function useIdle(active: boolean, afterMs = 6000): boolean {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    if (!active) {
      setIdle(false);
      return;
    }
    let timer = 0;
    let place = '';
    const wake = (event?: Event) => {
      if (event instanceof PointerEvent && event.type === 'pointermove') {
        // The page moving under a mouse that lies still is nobody at the screen
        const now = `${event.screenX},${event.screenY}`;
        if (now === place) return;
        place = now;
      }
      setIdle(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIdle(true), afterMs);
    };
    wake();
    for (const name of INPUTS) window.addEventListener(name, wake, { passive: true, capture: true });
    return () => {
      window.clearTimeout(timer);
      for (const name of INPUTS) window.removeEventListener(name, wake, true);
    };
  }, [active, afterMs]);
  return idle;
}
