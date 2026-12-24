import { useLayoutEffect, type RefObject } from 'react';

/**
 * Lets a pop-up leave gracefully. React takes it away at once, exactly as
 * before; the same, now lifeless, element is put back for a moment to play its
 * way out. Nothing waits for it and nothing inside it can be used.
 */
export function useExitGhost(ref: RefObject<HTMLElement>, shown: boolean) {
  useLayoutEffect(() => {
    const node = ref.current;
    if (!shown || !node) return;
    // Putting an element back resets its scrolling, so remember it
    const scrolled = new Map<Element, number>();
    const onScroll = (event: Event) => { if (event.target instanceof Element) scrolled.set(event.target, event.target.scrollTop); };
    node.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => {
      node.removeEventListener('scroll', onScroll, true);
      queueMicrotask(() => {
        // Still on the page (React's development double run), or no motion wanted
        if (node.isConnected || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        for (const dialog of [node, ...node.querySelectorAll('[role=dialog]')]) dialog.removeAttribute('role');
        node.setAttribute('aria-hidden', 'true');
        node.setAttribute('inert', '');
        node.style.pointerEvents = 'none';
        node.dataset.leaving = 'true';
        document.body.appendChild(node);
        scrolled.forEach((top, element) => { element.scrollTop = top; });
        window.setTimeout(() => node.remove(), 210);
      });
    };
  }, [ref, shown]);
}
