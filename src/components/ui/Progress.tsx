import type { CSSProperties, ReactNode } from 'react';
import { toneVars } from '../../lib/tone';
import { cn } from '../../lib/utils';

function share(value: number, max: number): number {
  return max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
}

interface ProgressBarProps {
  value: number;
  max: number;
  /** Any colour; it is darkened or lightened until it stands out from the track */
  color?: string | null;
  /** line: a hair along the edge of something, square at the ends */
  size?: 'line' | 'sm' | 'md';
  label: string;
  className?: string;
}

/** How much is done. Always the done share, so a full bar means finished everywhere. */
export function ProgressBar({ value, max, color, size = 'md', label, className }: ProgressBarProps) {
  const complete = max > 0 && value >= max;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      style={toneVars(color) as CSSProperties}
      className={cn('overflow-hidden bg-slate-200/70 dark:bg-slate-800', size === 'line' ? 'h-[3px]' : size === 'sm' ? 'h-1.5 rounded-full' : 'h-2 rounded-full', className)}
    >
      <div
        className={cn(
          'h-full w-full rounded-r-full transition-[transform,background-color] duration-700 ease-settle motion-safe:animate-bar-grow',
          complete ? 'bg-emerald-500' : 'bg-[color:var(--tone-bar)] dark:bg-[color:var(--tone-bar-dark)]'
        )}
        style={{ transform: `translateX(${share(value, max) - 100}%)` }}
      />
    </div>
  );
}

interface ProgressRingProps {
  value: number;
  max: number;
  /** Width in px on wide screens; a className can make it smaller */
  size?: number;
  stroke?: number;
  label: string;
  color?: string | null;
  /** On the navy panel: gold on a faint white track */
  onDark?: boolean;
  className?: string;
  children?: ReactNode;
}

export function ProgressRing({ value, max, size = 128, stroke = 11, label, color, onDark, className, children }: ProgressRingProps) {
  const done = share(value, max);
  const complete = max > 0 && value >= max;
  const radius = 60 - stroke / 2 - 1;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={cn('relative aspect-square shrink-0', className)}
      style={{ width: size, ...toneVars(color) } as CSSProperties}
    >
      <svg viewBox="0 0 120 120" fill="none" aria-hidden="true" className="h-full w-full -rotate-90">
        <circle cx="60" cy="60" r={radius} strokeWidth={stroke} className={onDark ? 'stroke-white/15' : 'stroke-slate-200 dark:stroke-slate-800'} />
        {done > 0 && (
          <circle
            cx="60"
            cy="60"
            r={radius}
            strokeWidth={stroke}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${done} 100`}
            className={cn(
              'transition-[stroke-dasharray,stroke] duration-700 ease-settle motion-safe:animate-ring-grow',
              complete ? 'stroke-emerald-400' : onDark ? 'stroke-gold-400' : 'stroke-[color:var(--tone-bar)] dark:stroke-[color:var(--tone-bar-dark)]'
            )}
          />
        )}
      </svg>
      {children && <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>}
    </div>
  );
}
