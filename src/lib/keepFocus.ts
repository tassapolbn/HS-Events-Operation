import { flushSync } from 'react-dom';

/**
 * A ticked job moves down to the done ones and takes the button that had the
 * keyboard with it. Whoever works with the keyboard goes on from the next one,
 * instead of starting at the top of the page again.
 */
export function keepFocus(selector: string, change: () => void) {
  const all = [...document.querySelectorAll<HTMLElement>(selector)];
  const at = all.findIndex((one) => one === document.activeElement);
  flushSync(change);
  if (at < 0 || all[at].isConnected) return;
  for (const one of [...all.slice(at + 1), ...all.slice(0, at).reverse()]) {
    if (!one.isConnected) continue;
    one.focus({ preventScroll: true });
    // One inside a closed list does not take it: try the next
    if (document.activeElement === one) return;
  }
}
