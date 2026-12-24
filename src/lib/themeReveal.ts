import { flushSync } from 'react-dom';

interface ViewTransitionLike {
  ready: Promise<unknown>;
}

/**
 * Changes between light and dark in a circle that spreads from the button.
 * Browsers without view transitions, and people who asked for less motion,
 * get the change at once.
 */
export function revealTheme(toggle: () => void, button: Element): void {
  const page = document as Document & { startViewTransition?: (update: () => void) => ViewTransitionLike };
  if (typeof page.startViewTransition !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    toggle();
    return;
  }
  const box = button.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  page
    .startViewTransition(() => flushSync(toggle))
    .ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 420, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', pseudoElement: '::view-transition-new(root)' }
      );
    })
    // Interrupted by the next change: the theme itself has already changed
    .catch(() => undefined);
}
