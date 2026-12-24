import { cn } from '../../lib/utils';

const RIBBONS = [
  { d: 'M750 -40 C 930 20, 1070 150, 1080 300 C 1086 390, 1036 450, 960 480', stroke: '#f0b323', width: 40, opacity: 0.2 },
  { d: 'M850 -60 C 1040 20, 1206 190, 1184 480', stroke: '#f0b323', width: 22, opacity: 0.12 },
  { d: 'M1160 -50 C 970 20, 810 160, 800 320 C 796 394, 834 450, 900 485', stroke: '#ffffff', width: 40, opacity: 0.07 }
];

/**
 * The crossing ribbons of the school's logo, faint behind a navy panel. The
 * panel must be `relative isolate overflow-hidden`. With `draw` they are drawn
 * once when the panel appears. `quiet` leaves the gold out, for places where
 * gold already means something, such as the menu.
 */
export function Ribbons({ className, draw = false, quiet = false }: { className?: string; draw?: boolean; quiet?: boolean }) {
  return (
    <svg
      viewBox="0 0 1200 420"
      preserveAspectRatio="xMaxYMid slice"
      fill="none"
      aria-hidden="true"
      className={cn('pointer-events-none absolute inset-0 -z-10 h-full w-full', className)}
    >
      {RIBBONS.map((ribbon, i) => (
        <path
          key={ribbon.d}
          d={ribbon.d}
          stroke={quiet ? '#ffffff' : ribbon.stroke}
          strokeWidth={ribbon.width}
          strokeOpacity={quiet ? 0.045 : ribbon.opacity}
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray={100}
          className={draw ? 'motion-safe:animate-ribbon-draw' : undefined}
          style={draw ? { animationDelay: `${i * 120}ms` } : undefined}
        />
      ))}
    </svg>
  );
}
