import { useMemo, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { Check, Plus, Wrench } from 'lucide-react';
import { isSameMonth, isToday, parseISO } from 'date-fns';
import { useLanguage } from '../../i18n';
import { prepLabel, type CalendarEntry } from '../../lib/calendarDays';
import { weekSlots, type WeekSlot } from '../../lib/calendarWeeks';
import { dayColor } from '../../lib/dayColors';
import { TONE_CHIP, toneVars } from '../../lib/tone';
import { cn, fillTemplate, formatDate } from '../../lib/utils';
import { entryTitle, prepWords } from './calendarWords';
import { DRAFT_LINES, EntryMark, PREP_OUTLINE } from './EntryParts';

/** A fourth line costs no more room than "+1 more" would */
const LINES = 4;
const LINE = 25;

/** Seven days at a time, from the first to the last day in view */
export function inWeeks(days: string[]): string[][] {
  return Array.from({ length: Math.ceil(days.length / 7) }, (_, i) => days.slice(i * 7, i * 7 + 7));
}

/** The weekday in its own colour, as on the display board */
export function weekdayVars(day: string): CSSProperties {
  const color = dayColor(day);
  return { '--day-ink': color.ink, '--day-rail': color.rail } as CSSProperties;
}
export const WEEKDAY_INK = 'text-[color:var(--day-ink)] dark:text-[color:var(--day-rail)]';

interface MonthProps {
  days: string[];
  month: Date;
  entriesByDay: Map<string, CalendarEntry[]>;
  onOpenDay: (day: string) => void;
  /** The Events team can start an event on a day */
  canAdd: boolean;
}

export function MonthGrid({ days, month, entriesByDay, onOpenDay, canAdd }: MonthProps) {
  const { t, lang } = useLanguage();
  const weeks = useMemo(() => inWeeks(days).map((week) => weekSlots(week, entriesByDay, LINES)), [days, entriesByDay]);
  // Pointing at an event also shows its setup day, and the rest of it in the next week
  const [pointed, setPointed] = useState<string | null>(null);

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-card dark:border-slate-800 dark:bg-slate-900">
      <div aria-hidden="true" className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800">
        {days.slice(0, 7).map((day) => (
          <div key={day} style={weekdayVars(day)} className={cn('px-2 py-2.5 text-center text-xs font-bold', WEEKDAY_INK)}>
            <span className="lg:hidden">{formatDate(day, lang, 'EEE')}</span>
            <span className="max-lg:hidden">{formatDate(day, lang, 'EEEE')}</span>
          </div>
        ))}
      </div>
      {weeks.map((week) => {
        const lines = week[0].slots.length;
        const crowded = week.some((day) => day.more > 0);
        return (
          <div key={week[0].day} className="relative border-b border-slate-200/80 last:border-b-0 dark:border-slate-800">
            <div className="grid grid-cols-7" style={{ minHeight: Math.max(108, 44 + lines * LINE + (crowded ? 22 : 0)) }}>
              {week.map(({ day }, i) => {
                const date = parseISO(day);
                const today = isToday(date);
                const inMonth = isSameMonth(date, month);
                return (
                  // The number is the way in for the keyboard; a mouse can press anywhere in the day
                  <div
                    key={day}
                    data-calendar-day={day}
                    onClick={() => onOpenDay(day)}
                    className={cn(
                      'group/day cursor-pointer border-r border-slate-100 p-1.5 transition-colors last:border-r-0 dark:border-slate-800/80',
                      today
                        ? 'bg-gold-50/80 hover:bg-gold-100/60 dark:bg-gold-950/25 dark:hover:bg-gold-950/40'
                        : cn('hover:bg-slate-100/70 dark:hover:bg-slate-800/50', (i > 4 || !inMonth) && 'bg-slate-50/80 dark:bg-slate-950/30')
                    )}
                  >
                    <div className="flex h-7 items-center justify-between">
                      <button
                        type="button"
                        onClick={(event) => { event.stopPropagation(); onOpenDay(day); }}
                        aria-label={fillTemplate(t('calendar.openDay'), { date: formatDate(day, lang, 'EEEE d MMMM') })}
                        aria-current={today ? 'date' : undefined}
                        className={cn(
                          'inline-flex h-7 min-w-7 items-center justify-center rounded-full px-1 text-[13px] tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 dark:focus-visible:ring-gold-300',
                          today
                            ? 'bg-gold-400 font-extrabold text-navy-950'
                            : inMonth
                              ? 'font-bold text-slate-700 hover:bg-slate-200 dark:text-slate-200 dark:hover:bg-slate-700'
                              : 'font-medium text-slate-500 hover:bg-slate-200 dark:text-slate-500 dark:hover:bg-slate-700'
                        )}
                      >
                        {formatDate(day, lang, 'd')}
                      </button>
                      {canAdd && (
                        <Link
                          to={`/events/new?date=${day}`}
                          onClick={(event) => event.stopPropagation()}
                          aria-label={fillTemplate(t('calendar.newOn'), { date: formatDate(day, lang, 'd MMMM') })}
                          title={fillTemplate(t('calendar.newOn'), { date: formatDate(day, lang, 'd MMMM') })}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-full text-slate-500 opacity-0 transition-[opacity,background-color,color] hover:bg-navy-800 hover:text-white focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 group-hover/day:opacity-100 dark:text-slate-400 dark:hover:bg-gold-400 dark:hover:text-navy-950 [@media(hover:none)]:hidden"
                        >
                          <Plus aria-hidden="true" className="h-4 w-4" />
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="pointer-events-none absolute inset-x-0 top-[38px] grid grid-cols-7 gap-y-[3px]" style={{ gridAutoRows: LINE - 3 }}>
              {week.flatMap(({ day, slots, more }, i) => [
                ...slots.map((slot, line) =>
                  slot && slot !== 'covered' ? (
                    <MonthEntry
                      key={slot.entry.key}
                      slot={slot}
                      style={{ gridColumn: `${i + 1} / span ${slot.span}`, gridRow: line + 1 }}
                      dimmed={pointed !== null && pointed !== slot.entry.event.id}
                      onPoint={setPointed}
                    />
                  ) : null
                ),
                more > 0 ? (
                  <button
                    key={`more-${day}`}
                    type="button"
                    onClick={() => onOpenDay(day)}
                    style={{ gridColumn: i + 1, gridRow: lines + 1 }}
                    className="pointer-events-auto mx-1.5 rounded-md px-1.5 text-left text-[11px] font-bold text-slate-600 hover:bg-slate-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 dark:text-slate-300 dark:hover:bg-slate-700"
                  >
                    {fillTemplate(t('calendar.more'), { n: more })}
                  </button>
                ) : null
              ])}
            </div>
          </div>
        );
      })}
      <Legend />
    </div>
  );
}

interface MonthEntryProps {
  slot: WeekSlot;
  style: CSSProperties;
  dimmed: boolean;
  onPoint: (eventId: string | null) => void;
}

/**
 * Several days: one bar in the event's own colour, really as long as the
 * event. One day: a tint of it with a stripe. Setup and pack-up: an outline.
 */
function MonthEntry({ slot, style, dimmed, onPoint }: MonthEntryProps) {
  const { t, lang } = useLanguage();
  const { entry, fromBefore, toAfter } = slot;
  const { event } = entry;
  const bar = entry.kind === 'event' && entry.dayCount > 1;
  const name = entry.kind === 'prep' ? `${prepLabel(entry, prepWords(t))} · ${event.name}` : event.name;
  return (
    <Link
      to={`/events/${event.id}`}
      data-calendar-entry={entry.kind}
      title={entryTitle(entry, t, lang)}
      style={{ ...(toneVars(event.header_color) as CSSProperties), ...style }}
      onMouseEnter={() => onPoint(event.id)}
      onMouseLeave={() => onPoint(null)}
      onFocus={() => onPoint(event.id)}
      onBlur={() => onPoint(null)}
      className={cn(
        'pointer-events-auto relative flex h-[22px] min-w-0 items-center gap-1 overflow-hidden text-[11.5px] font-semibold leading-none',
        'transition-[opacity,filter,background-color] duration-200 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 focus-visible:ring-offset-1 dark:focus-visible:ring-gold-300 dark:focus-visible:ring-offset-slate-900',
        fromBefore ? 'rounded-l-none pl-2' : 'ml-1.5 rounded-l-md',
        toAfter ? 'rounded-r-none' : 'mr-1.5 rounded-r-md',
        dimmed && 'opacity-50',
        bar
          ? 'bg-[color:var(--tone)] px-2 text-[color:var(--tone-on)] ring-1 ring-inset ring-black/5 hover:brightness-110 dark:ring-white/15'
          : entry.kind === 'prep'
            ? cn('px-1.5', PREP_OUTLINE)
            : cn('pl-2.5 pr-1.5 hover:brightness-95 dark:hover:brightness-125', TONE_CHIP)
      )}
    >
      {!bar && entry.kind === 'event' && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-[3px] bg-[color:var(--tone-bar)] dark:bg-[color:var(--tone-bar-dark)]" />}
      {event.status === 'draft' && <span aria-hidden="true" className={cn('absolute inset-0', DRAFT_LINES)} />}
      <EntryMark entry={entry} />
      {/* The hour only where the name still has room beside it */}
      {!bar && entry.time && <span className="shrink-0 font-bold tabular-nums max-xl:hidden">{entry.time}</span>}
      <span className="relative truncate py-1">{name}</span>
      {event.status === 'draft' && <span className="sr-only">{t('eventStatus.draft')}</span>}
      {event.status === 'completed' && <span className="sr-only">{t('eventStatus.completed')}</span>}
    </Link>
  );
}

/** What the outline, the lines and the tick stand for */
function Legend() {
  const { t } = useLanguage();
  const box = 'inline-flex h-4 w-6 items-center justify-center overflow-hidden rounded';
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 border-t border-slate-200/80 px-4 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
      <li className="flex items-center gap-2">
        <span aria-hidden="true" className={cn(box, 'border border-dashed border-slate-400 text-slate-500 dark:text-slate-400')}><Wrench className="h-2.5 w-2.5" /></span>
        {t('calendar.legendPrep')}
      </li>
      <li className="flex items-center gap-2">
        <span aria-hidden="true" className={cn(box, 'relative bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200')}><span className={cn('absolute inset-0', DRAFT_LINES)} /></span>
        {t('eventStatus.draft')}
      </li>
      <li className="flex items-center gap-2">
        <span aria-hidden="true" className={cn(box, 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200')}><Check strokeWidth={3} className="h-2.5 w-2.5" /></span>
        {t('eventStatus.completed')}
      </li>
    </ul>
  );
}
