import { useRef, type TouchEvent } from 'react';

/** Shorter than this is a tap that slipped */
const LEAST = 60;
/** The phone's own "back" swipe starts at the very edge of the screen */
const EDGE = 24;

/** A sideways swipe with one finger. Scrolling up and down is left alone. */
export function useSwipe({ onLeft, onRight }: { onLeft: () => void; onRight: () => void }) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart: (event: TouchEvent) => {
      const touch = event.touches[0];
      const atEdge = touch.clientX < EDGE || touch.clientX > window.innerWidth - EDGE;
      start.current = event.touches.length === 1 && !atEdge ? { x: touch.clientX, y: touch.clientY } : null;
    },
    onTouchEnd: (event: TouchEvent) => {
      const from = start.current;
      start.current = null;
      if (!from) return;
      const touch = event.changedTouches[0];
      const x = touch.clientX - from.x;
      if (Math.abs(x) < LEAST || Math.abs(x) < 2 * Math.abs(touch.clientY - from.y)) return;
      if (x < 0) onLeft();
      else onRight();
    }
  };
}
