import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { PartyPopper } from 'lucide-react';
import { useLanguage } from '../../i18n';

export interface FinishedEvent {
  id: string;
  name: string;
  color: string;
  jobs: number;
}

const STRIPS = 48;
const SHOWER_MS = 2400;
const NOTE_MS = 5500;

/** Paper thrown up from the lower middle of the screen; each strip only moves and fades */
function PaperShower({ colors }: { colors: string[] }) {
  const strips = useMemo(
    () =>
      Array.from({ length: STRIPS }, (_, i) => {
        // Three steps that never fall in line with each other: evenly spread, but not arranged
        const a = (i * 0.7549 + 0.21) % 1;
        const b = (i * 0.5698 + 0.43) % 1;
        const c = (i * 0.3247 + 0.11) % 1;
        return {
          '--x': `${((a - 0.5) * 92).toFixed(1)}vw`,
          '--y': `${(-(28 + b * 46)).toFixed(1)}vh`,
          '--r': `${Math.round((c - 0.5) * 1900)}deg`,
          '--ax': (c - 0.4).toFixed(2),
          '--ay': (b - 0.6).toFixed(2),
          width: i % 3 === 0 ? 14 : 9,
          height: i % 3 === 0 ? 9 : 20,
          backgroundColor: colors[i % colors.length],
          animationDelay: `${Math.round(c * 240)}ms`,
          animationDuration: `${1650 + Math.round(b * 500)}ms`
        } as CSSProperties;
      }),
    [colors]
  );
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[55] overflow-hidden motion-reduce:hidden">
      {strips.map((style, i) => (
        <span key={i} className="absolute left-1/2 top-[82%] rounded-[2px] opacity-0 motion-safe:animate-confetti" style={style} />
      ))}
    </div>
  );
}

/**
 * The last job of a whole event has been ticked: a short shower of paper and
 * the good news, on every open board, also when somebody ticked it on a phone.
 */
export function Celebration({ finished, colors }: { finished: { at: number; events: FinishedEvent[] } | null; colors: string[] }) {
  const { lang } = useLanguage();
  const [stage, setStage] = useState<'shower' | 'note' | 'over'>('over');
  useEffect(() => {
    if (!finished) return;
    setStage('shower');
    const timers = [window.setTimeout(() => setStage('note'), SHOWER_MS), window.setTimeout(() => setStage('over'), NOTE_MS)];
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [finished]);

  const shown = finished && stage !== 'over' ? finished : null;
  const paper = useMemo(() => [...(finished?.events ?? []).map((event) => event.color), '#f0b323', '#1a3c5e', ...colors], [finished, colors]);
  const jobs = shown?.events.reduce((sum, event) => sum + event.jobs, 0) ?? 0;
  return (
    <>
      {shown && stage === 'shower' && <PaperShower key={shown.at} colors={paper} />}
      {/* Always in the page, so that screen readers are told when it fills */}
      <div role="status" className="pointer-events-none fixed inset-x-4 bottom-6 z-[56] flex justify-center">
        {shown && (
          <p key={shown.at} data-celebration className="flex max-w-xl animate-toast-in items-center gap-3 rounded-2xl bg-navy-900 px-5 py-3.5 text-base font-bold text-white shadow-lift ring-1 ring-white/15 sm:text-lg">
            <PartyPopper aria-hidden="true" className="h-6 w-6 shrink-0 text-gold-300" />
            <span className="min-w-0">
              {lang === 'th' ? `เสร็จครบทั้ง ${jobs} งาน` : jobs === 1 ? 'The last job is done' : `All ${jobs} jobs done`}
              <span className="font-semibold text-white/80"> · {shown.events.map((event) => event.name).join(', ')}</span>
            </span>
          </p>
        )}
      </div>
    </>
  );
}
