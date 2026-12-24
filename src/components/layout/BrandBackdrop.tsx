import { useId, type ReactNode } from 'react';
import { cn } from '../../lib/utils';

/** Two ribbons looping across each other, as in the school's logo; they cross behind the card */
const RIBBONS = [
  { d: 'M1320 96 C 960 -20, 560 150, 458 420 C 394 590, 458 742, 640 900', gold: false, width: 74, opacity: 0.08 },
  { d: 'M1320 -30 C 870 -90, 400 110, 334 440 C 298 620, 364 770, 510 900', gold: false, width: 34, opacity: 0.045 },
  { d: 'M-120 96 C 240 -20, 640 150, 742 420 C 806 590, 742 742, 560 900', gold: true, width: 74, opacity: 1 },
  { d: 'M-120 -30 C 330 -90, 800 110, 866 440 C 902 620, 836 770, 690 900', gold: true, width: 34, opacity: 0.5 }
];

/** The navy page behind the sign-in card, the new password and the choice of board */
export function BrandBackdrop({ children, className }: { children: ReactNode; className?: string }) {
  const satin = useId();
  return (
    <div
      className={cn(
        'relative isolate flex min-h-screen min-h-[100dvh] items-center justify-center overflow-hidden bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 px-4 py-10',
        className
      )}
    >
      <svg viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" fill="none" aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 h-full w-full">
        <defs>
          {/* Like satin: quiet where the logo stands on it, bright where the ribbon comes in and goes out */}
          <linearGradient id={satin} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="240" y2="800">
            <stop offset="0" stopColor="#f0b323" stopOpacity="0.62" />
            <stop offset="0.3" stopColor="#d08a1a" stopOpacity="0.26" />
            <stop offset="0.62" stopColor="#d9961c" stopOpacity="0.4" />
            <stop offset="1" stopColor="#f5bd2f" stopOpacity="0.74" />
          </linearGradient>
        </defs>
        {RIBBONS.map((ribbon, i) => (
          <path
            key={ribbon.d}
            d={ribbon.d}
            stroke={ribbon.gold ? `url(#${satin})` : '#ffffff'}
            strokeWidth={ribbon.width}
            strokeOpacity={ribbon.opacity}
            pathLength={100}
            strokeDasharray={100}
            className="motion-safe:animate-ribbon-draw"
            style={{ animationDelay: `${i * 110}ms` }}
          />
        ))}
      </svg>
      {children}
    </div>
  );
}
