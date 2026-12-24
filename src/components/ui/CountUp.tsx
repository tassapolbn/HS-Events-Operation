import { useEffect, useRef, useState } from 'react';
import { cn } from '../../lib/utils';

const ROLL_MS = 600;

/** A number that rolls to its new value, so a change is noticed */
export function CountUp({ value, className }: { value: number; className?: string }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);

  useEffect(() => {
    const start = from.current;
    if (start === value) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      from.current = value;
      setShown(value);
      return;
    }
    const began = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const progress = Math.min(1, Math.max(0, (now - began) / ROLL_MS));
      const current = Math.round(start + (value - start) * (1 - (1 - progress) ** 3));
      from.current = current;
      setShown(current);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    // A tab in the background gets no frames, but must still end on the right number
    const settle = window.setTimeout(() => {
      from.current = value;
      setShown(value);
    }, ROLL_MS + 100);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(settle);
    };
  }, [value]);

  return (
    <span className={cn('tabular-nums', className)}>
      <span aria-hidden="true">{shown}</span>
      <span className="sr-only">{value}</span>
    </span>
  );
}
