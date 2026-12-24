import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { useLanguage } from '../../i18n';
import type { StageItem, TodaySchedule } from '../../lib/todaySchedule';
import { toneOf } from '../../lib/tone';
import { cn } from '../../lib/utils';

const HEADER = 22;
/** Below this share of the day a block is a sliver, and a word in it would be a letter */
const ROOM_FOR_TEXT = 0.07;
/** An hour this close to the time of day is left out: the time is written over it */
const UNDER_THE_TIME = 0.045;

const clock = (item: StageItem) => (item.endLabel ? `${item.startLabel}–${item.endLabel}` : item.startLabel);

/** The whole day on one line of hours, on the navy panel, with a gold line where it is now */
export function DayRibbon({ schedule, time }: { schedule: TodaySchedule; time: string }) {
  const { t } = useLanguage();
  const { from, to, lanes, nowAt } = schedule;
  const hours = to - from;
  // Many things at once get lower rows, so the panel does not grow into a wall
  const lane = lanes > 2 ? 40 : 58;
  const every = hours > 14 ? 2 : 1;
  const timed = schedule.items.filter((item) => item.state !== 'untimed');

  return (
    <div role="group" aria-label={t('dashboard.schedule')} className="relative" style={{ height: HEADER + lanes * lane + 6 }}>
      {/* The hours, and a faint line for each */}
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 overflow-hidden rounded-xl bg-black/20" style={{ top: HEADER }}>
        {Array.from({ length: hours - 1 }, (_, i) => (
          <span key={i} className="absolute inset-y-0 w-px bg-white/[.07]" style={{ left: `${((i + 1) / hours) * 100}%` }} />
        ))}
      </div>
      {Array.from({ length: hours + 1 }, (_, i) =>
        i % every === 0 && (nowAt === null || Math.abs(i / hours - nowAt) > UNDER_THE_TIME) ? (
          <span
            key={i}
            aria-hidden="true"
            className={cn(
              'absolute top-0 text-[0.6875rem] font-semibold tabular-nums leading-4 text-white/60',
              i === 0 ? 'left-0' : i === hours ? 'right-0' : '-translate-x-1/2'
            )}
            style={i === 0 || i === hours ? undefined : { left: `${(i / hours) * 100}%` }}
          >
            {String(from + i).padStart(2, '0')}
          </span>
        ) : null
      )}

      {timed.map((item, i) => {
        const tone = toneOf(toneOf(item.color).stage);
        const name = item.title || item.eventName;
        const jobs = item.total > 0 ? `${item.done}/${item.total}` : '';
        return (
          <Link
            key={item.key}
            to={`/events/${item.eventId}`}
            title={[clock(item), item.title, item.eventName, item.location, jobs].filter(Boolean).join(' · ')}
            aria-label={[clock(item), item.title, item.eventName, jobs].filter(Boolean).join(', ')}
            className={cn(
              'absolute flex min-w-[6px] animate-page-in flex-col justify-center overflow-hidden rounded-lg text-xs leading-tight transition-[filter,opacity,box-shadow] duration-200 hover:brightness-110 hover:opacity-100',
              'focus-visible:z-20 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-300',
              item.state === 'live' ? 'z-10 shadow-lg ring-2 ring-gold-400' : 'ring-1 ring-inset ring-white/20',
              item.state === 'past' && 'opacity-60',
              item.width >= ROOM_FOR_TEXT && 'px-2.5'
            )}
            style={{
              left: `${item.left * 100}%`,
              width: `${item.width * 100}%`,
              top: HEADER + 4 + item.lane * lane,
              height: lane - 6,
              backgroundColor: tone.solid,
              color: tone.onSolid,
              animationDelay: `${120 + Math.min(i, 7) * 40}ms`
            }}
          >
            {item.width >= ROOM_FOR_TEXT && (
              <>
                <span className="truncate font-bold">{name}</span>
                {lanes <= 2 && (
                  <span className="flex items-center gap-1 truncate opacity-85">
                    <span className="truncate tabular-nums">{clock(item)}{jobs && ` · ${jobs}`}</span>
                    {item.total > 0 && item.done === item.total && <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={3} />}
                  </span>
                )}
              </>
            )}
          </Link>
        );
      })}

      {nowAt !== null && (
        <div
          aria-hidden="true"
          data-now-line
          className="pointer-events-none absolute inset-y-0 z-20 w-0.5 animate-fade-in rounded-full bg-gold-400 shadow-[0_0_12px_2px_rgba(240,179,35,.5)]"
          style={{ left: `${nowAt * 100}%`, animationDelay: '480ms', animationFillMode: 'backwards' }}
        >
          <span
            className={cn(
              'absolute -top-1 rounded-full bg-gold-400 px-2 text-[0.6875rem] font-extrabold tabular-nums leading-5 text-navy-950',
              nowAt < 0.04 ? 'left-0' : nowAt > 0.96 ? 'right-0' : 'left-1/2 -translate-x-1/2'
            )}
          >
            {time}
          </span>
        </div>
      )}
    </div>
  );
}

/** The same day as a list, for phones, where the ribbon would be all slivers */
export function DayList({ schedule, time }: { schedule: TodaySchedule; time: string }) {
  const { t } = useLanguage();
  const timed = schedule.items.filter((item) => item.state !== 'untimed');
  const begun = timed.filter((item) => item.state !== 'later').length;
  const divider = (
    <li key="now" aria-hidden="true" className="flex items-center gap-2 py-1 text-[0.6875rem] font-extrabold tabular-nums text-gold-300">
      <span className="rounded-full bg-gold-400 px-2 leading-5 text-navy-950">{time}</span>
      <span className="h-px flex-1 bg-gold-400/50" />
      {t('dashboard.now')}
    </li>
  );
  const rows = timed.map((item) => (
    <li key={item.key} className={cn(item.state === 'past' && 'opacity-60')}>
      <Link
        to={`/events/${item.eventId}`}
        className="flex min-h-11 items-center gap-3 rounded-lg py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-300"
      >
        <span className="w-11 shrink-0 text-sm font-bold tabular-nums">{item.startLabel}</span>
        <span aria-hidden="true" className="h-9 w-1 shrink-0 rounded-full" style={{ backgroundColor: toneOf(item.color).stageBar }} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold">{item.title || item.eventName}</span>
          <span className="block truncate text-xs text-white/70">{[item.title ? item.eventName : '', item.location].filter(Boolean).join(' · ')}</span>
        </span>
        {item.total > 0 && (
          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold tabular-nums text-white/80">
            {item.done === item.total && <Check className="h-3.5 w-3.5 text-emerald-300" strokeWidth={3} />}
            {item.done}/{item.total}
          </span>
        )}
      </Link>
    </li>
  ));
  return <ol aria-label={t('dashboard.schedule')}>{[...rows.slice(0, begun), divider, ...rows.slice(begun)]}</ol>;
}
