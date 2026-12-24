import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';

interface Placement {
  x: number;
  y: number;
  width: number;
  height: number;
  /** It moves to another option; anything else (first showing, a resize) is instant */
  glide: boolean;
}

const samePlace = (a: Placement | null, b: Placement | null) =>
  a === b || (!!a && !!b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height);

/**
 * Where the highlight behind the chosen option belongs, so that one highlight
 * can slide from option to option instead of one going dark while another
 * lights up. The option is found by a selector inside the container.
 */
export function useSlidingIndicator(
  containerRef: RefObject<HTMLElement>,
  selector = '[data-active="true"]'
): { style: CSSProperties; glide: boolean } {
  const [placement, setPlacement] = useState<Placement | null>(null);
  const lastActive = useRef<HTMLElement | null>(null);
  // What was measured last. The comparison is made here and never inside the state update:
  // measuring runs after every render, so an update that is still waiting its turn (a web
  // font arriving while a page loads) would otherwise ask for another render each time, forever
  const lastPlacement = useRef<Placement | null>(null);

  const measure = useCallback(() => {
    const active = containerRef.current?.querySelector<HTMLElement>(selector) ?? null;
    const glide = active !== null && lastActive.current !== null && lastActive.current !== active;
    lastActive.current = active;
    // A container that is not displayed (the phone menu on a wide screen) measures as nothing
    const next =
      active && active.offsetWidth > 0
        ? { x: active.offsetLeft, y: active.offsetTop, width: active.offsetWidth, height: active.offsetHeight, glide }
        : null;
    if (samePlace(lastPlacement.current, next)) return;
    lastPlacement.current = next;
    setPlacement(next);
  }, [containerRef, selector]);

  // After every render: another option may be chosen, or a translated label be wider
  useLayoutEffect(measure);

  // And without a render: the web font arrives, or the window changes size
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    for (const child of Array.from(container.children)) observer.observe(child);
    return () => observer.disconnect();
  }, [containerRef, measure]);

  return placement
    ? { glide: placement.glide, style: { transform: `translate(${placement.x}px, ${placement.y}px)`, width: placement.width, height: placement.height } }
    : { glide: false, style: { visibility: 'hidden' } };
}
