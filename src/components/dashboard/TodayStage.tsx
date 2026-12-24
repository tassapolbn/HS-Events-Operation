import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../i18n';
import { bangkokDayTime, prepLabel, type CalendarEntry } from '../../lib/calendarDays';
import { dayColor } from '../../lib/dayColors';
import { daysBetween } from '../../lib/eventDays';
import type { StageItem, TodaySchedule } from '../../lib/todaySchedule';
import { toneOf } from '../../lib/tone';
import { cn, fillTemplate, formatDate, formatDateRange } from '../../lib/utils';
import { waitLabel } from '../../lib/waitLabel';
import type { Department, EventWithTasks } from '../../types';
import { prepWords } from '../calendar/calendarWords';
import { CountUp } from '../ui/CountUp';
import { DateTile } from '../ui/DateTile';
import { ProgressRing } from '../ui/Progress';
import { Ribbons } from '../ui/Ribbons';
import { DayList, DayRibbon } from './DayRibbon';

interface TodayStageProps {
  today: string;
  now: number;
  schedule: TodaySchedule;
  /** Tomorrow's entries, for the strip at the foot */
  tomorrow: CalendarEntry[];
  /** The next event after today, for the days with nothing on */
  nextEvent: EventWithTasks | null;
  departments: Department[];
  /** Buttons, in the `stage` look */
  actions?: ReactNode;
}

/** More rows than this and the panel would only repeat the ribbon below it */
const MOST_ROWS = 3;

const panel = 'mt-1 block max-w-xl rounded-2xl bg-white/[.08] p-4 ring-1 ring-inset ring-white/10';
const pressable = 'transition-colors duration-200 hover:bg-white/[.13] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-300';

/**
 * The top of the Dashboard: what is on now or comes next, how far today's jobs
 * are, and the day from its first hour to its last. It looks finished on a day
 * with seven sessions and on a day with none.
 */
export function TodayStage({ today, now, schedule, tomorrow, nextEvent, departments, actions }: TodayStageProps) {
  const { t, lang, deptName } = useLanguage();
  const { profile } = useAuth();
  const time = bangkokDayTime(new Date(now).toISOString())?.time ?? '';
  const hour = Number(time.slice(0, 2));
  const greeting = t(hour >= 5 && hour < 12 ? 'dashboard.morning' : hour >= 12 && hour < 17 ? 'dashboard.afternoon' : 'dashboard.evening');
  const first = (profile?.full_name ?? '').trim().split(/\s+/)[0] ?? '';
  // Thai writes the title and a Thai name as one word
  const hello = !first ? greeting : lang === 'th' ? `${greeting} คุณ${/^[A-Za-z]/.test(first) ? ' ' : ''}${first}` : `${greeting}, ${first}`;
  const date = lang === 'th' ? `วัน${formatDate(today, lang, "EEEE'ที่' d MMMM yyyy")}` : formatDate(today, lang, 'EEEE d MMMM yyyy');

  const { live, next, items, jobs } = schedule;
  const untimed = items.filter((item) => item.state === 'untimed');
  const words = prepWords(t);

  const pill = (label: string, isLive = false) => (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-gold-400 px-2.5 py-1 text-xs font-bold leading-4 text-navy-950">
      {isLive && <span aria-hidden="true" className="h-2 w-2 rounded-full bg-navy-950 motion-safe:animate-pulse" />}
      {label}
    </span>
  );
  /** Under the name: the event (when the name is the session's), what kind of day, and the place */
  const about = (item: StageItem) => (
    <span className="mt-0.5 flex min-w-0 items-center gap-2 text-sm text-white/75">
      <span aria-hidden="true" className="h-3.5 w-1 shrink-0 rounded-full" style={{ backgroundColor: toneOf(item.color).stageBar }} />
      <span className="truncate">
        {[item.prep && !item.title ? t(item.prep === 'before' ? 'calendar.prepDay' : 'calendar.afterDay') : '', item.title ? item.eventName : '', item.location].filter(Boolean).join(' · ')}
      </span>
    </span>
  );

  const focus = (() => {
    if (live.length === 1) {
      const [item] = live;
      const passed = item.start !== null && item.end !== null ? Math.min(1, Math.max(0, (now - item.start) / (item.end - item.start))) : 0;
      return (
        <Link to={`/events/${item.eventId}`} className={cn(panel, pressable)}>
          <span className="flex flex-wrap items-center gap-2">
            {pill(t('dashboard.happeningNow'), true)}
            {item.endLabel && <span className="text-xs font-bold text-gold-200">{fillTemplate(t('dashboard.until'), { time: item.endLabel })}</span>}
          </span>
          <span className="mt-2.5 flex items-baseline gap-3">
            <span className="text-2xl font-extrabold tabular-nums">{item.startLabel}</span>
            <span className="min-w-0 truncate text-lg font-bold">{item.title || item.eventName}</span>
          </span>
          {about(item)}
          {item.endLabel && (
            <span aria-hidden="true" className="mt-3 block h-1 overflow-hidden rounded-full bg-white/15">
              <span className="block h-full w-full rounded-full bg-gold-400 transition-transform duration-700 ease-settle" style={{ transform: `translateX(${(passed - 1) * 100}%)` }} />
            </span>
          )}
        </Link>
      );
    }
    if (live.length > 1 || (!next && untimed.length > 0 && items.length === untimed.length)) {
      const rows = live.length > 1 ? live : untimed;
      return (
        <div className={panel}>
          {live.length > 1 ? pill(`${t('dashboard.happeningNow')} · ${live.length}`, true) : pill(t('dashboard.today'))}
          <ul className="mt-2 divide-y divide-white/10">
            {rows.slice(0, MOST_ROWS).map((item) => (
              <li key={item.key}>
                <Link to={`/events/${item.eventId}`} className={cn('-mx-2 flex items-center gap-3 rounded-lg px-2 py-2', pressable)}>
                  <span className={cn('shrink-0 text-sm font-bold tabular-nums', !item.startLabel && 'font-medium text-white/70')}>{item.startLabel || t('dashboard.noTimeSet')}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold leading-snug">{item.title || item.eventName}</span>
                    {about(item)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      );
    }
    if (next && next.start !== null) {
      return (
        <Link to={`/events/${next.eventId}`} className={cn(panel, pressable)}>
          <span className="flex flex-wrap items-center gap-2">
            {pill(t('dashboard.next'))}
            <span className="text-xs font-bold text-gold-200">{waitLabel(Math.max(1, Math.ceil((next.start - now) / 60_000)), lang)}</span>
          </span>
          <span className="mt-2.5 flex items-baseline gap-3">
            <span className="text-2xl font-extrabold tabular-nums">{next.startLabel}</span>
            <span className="min-w-0 truncate text-lg font-bold">{next.title || next.eventName}</span>
          </span>
          {about(next)}
        </Link>
      );
    }
    // Nothing left today: look ahead
    const headline = items.length > 0 ? t('dashboard.finished') : t('dashboard.nothingToday');
    if (!nextEvent) {
      return (
        <div className={panel}>
          <p className="text-lg font-bold">{headline}</p>
          <p className="mt-0.5 text-sm text-white/75">{t('dashboard.noUpcoming')}</p>
        </div>
      );
    }
    const days = daysBetween(today, nextEvent.event_date);
    return (
      <Link to={`/events/${nextEvent.id}`} className={cn(panel, pressable)}>
        <span className="block text-sm font-semibold text-white/75">{headline}</span>
        <span className="mt-3 flex items-center gap-4">
          <DateTile day={nextEvent.event_date} className="ring-white/20" />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              {pill(t('dashboard.comingUp'))}
              <span className="text-xs font-bold text-gold-200">{days === 1 ? t('events.tomorrow') : waitLabel(days * 1440, lang)}</span>
            </span>
            <span className="mt-1.5 line-clamp-2 text-lg font-bold leading-snug">{nextEvent.name}</span>
            <span className="mt-0.5 block truncate text-sm text-white/75">{[formatDateRange(nextEvent.event_date, nextEvent.end_date, lang), nextEvent.location].filter(Boolean).join(' · ')}</span>
          </span>
        </span>
      </Link>
    );
  })();

  // The ring counts today's jobs; on a day with none, the next event's
  const ahead = items.length === 0 ? (nextEvent?.event_tasks ?? []).filter((task) => task.status !== 'cancelled') : [];
  const ring = items.length > 0
    ? jobs
    : ahead.reduce(
        (sum, task) => {
          sum.total += 1;
          if (task.status === 'completed') sum.done += 1;
          else sum.open[task.department_id] = (sum.open[task.department_id] ?? 0) + 1;
          return sum;
        },
        { done: 0, total: 0, open: {} as Record<string, number> }
      );
  const left = ring.total - ring.done;

  return (
    <section
      aria-label={t('dayAlerts.today')}
      data-today-stage
      className="relative isolate overflow-hidden rounded-3xl bg-navy-900 text-white shadow-lift dark:ring-1 dark:ring-white/10"
      style={{ backgroundImage: 'radial-gradient(120% 150% at 100% 0%, #2d5885 0%, #1a3c5e 45%, #112840 100%)' }}
    >
      <Ribbons draw />
      <div className="space-y-5 p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm font-semibold text-white/80">
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: dayColor(today).rail }} />
              {date}
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
              <span className="sr-only">{t('dashboard.title')}: </span>
              {hello}
            </h1>
          </div>
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-8 lg:pr-3">
          <div className="min-w-0">{focus}</div>
          {ring.total > 0 && (
            <div className="flex items-center gap-5">
              <ProgressRing
                value={ring.done}
                max={ring.total}
                onDark
                size={124}
                className="max-sm:!w-[6.5rem]"
                label={`${t(items.length > 0 ? 'dashboard.jobsToday' : 'dashboard.jobsDone')}: ${ring.done}/${ring.total}`}
              >
                <span className="text-3xl font-extrabold tabular-nums leading-none max-sm:text-2xl">
                  <CountUp value={ring.done} />
                  <span className="text-base font-bold text-white/60">/{ring.total}</span>
                </span>
                <span className="mt-1 text-xs font-semibold text-white/80">{t(items.length > 0 ? 'dashboard.jobsToday' : 'dashboard.jobsDone')}</span>
              </ProgressRing>
              <div className="min-w-0 flex-1 text-sm text-white/80 lg:hidden xl:block">
                <p className="font-bold text-white">
                  {left === 0 ? t('events.allJobsDone') : left === 1 ? t('dashboard.jobLeft') : fillTemplate(t('dashboard.jobsLeft'), { n: left })}
                </p>
                <ul className="mt-1 space-y-0.5">
                  {departments
                    .filter((dept) => ring.open[dept.id])
                    .map((dept) => (
                      <li key={dept.id} className="flex items-center gap-2">
                        <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full ring-1 ring-white/30" style={{ backgroundColor: dept.color }} />
                        <span className="min-w-0 truncate xl:max-w-[11rem]">{deptName(dept)}</span>
                        <span className="font-bold tabular-nums text-white">{ring.open[dept.id]}</span>
                      </li>
                    ))}
                </ul>
              </div>
            </div>
          )}
        </div>

        {schedule.lanes > 0 && (
          <>
            <div className="hidden sm:block">
              <DayRibbon schedule={schedule} time={time} />
            </div>
            <div className="border-t border-white/10 pt-2 sm:hidden">
              <DayList schedule={schedule} time={time} />
            </div>
          </>
        )}
        {schedule.lanes > 0 && untimed.length > 0 && (
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm">
            <span className="text-white/70">{t('dashboard.noTimeSet')}:</span>
            {untimed.map((item) => (
              <Link
                key={item.key}
                to={`/events/${item.eventId}`}
                title={[item.title, item.eventName, item.location].filter(Boolean).join(' · ')}
                className={cn('inline-flex max-w-full items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ring-white/10', pressable)}
              >
                <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: toneOf(item.color).stageBar }} />
                <span className="truncate">{item.title || item.eventName}</span>
                {item.total > 0 && <span className="tabular-nums text-white/70">{item.done}/{item.total}</span>}
              </Link>
            ))}
          </p>
        )}
      </div>

      {tomorrow.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-white/10 bg-black/15 px-5 py-3 text-sm sm:px-7">
          <span className="rounded-md bg-white/15 px-2 py-0.5 text-xs font-bold">{t('dayAlerts.tomorrow')}</span>
          {tomorrow.map((entry) => (
            <Link
              key={entry.key}
              to={`/events/${entry.event.id}`}
              className="min-w-0 rounded font-semibold underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-300 max-sm:py-1.5"
            >
              {entry.kind === 'prep' && <span className="font-normal text-white/75">{prepLabel(entry, words)} · </span>}
              {entry.event.name}
              {entry.time && <span className="font-normal tabular-nums text-white/70"> {entry.time}</span>}
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
