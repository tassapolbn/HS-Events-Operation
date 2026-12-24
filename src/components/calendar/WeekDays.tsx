import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { isToday, parseISO } from 'date-fns';
import { useLanguage } from '../../i18n';
import { prepLabel, type CalendarEntry } from '../../lib/calendarDays';
import { TONE_CHIP, toneVars } from '../../lib/tone';
import { cn, fillTemplate, formatDate } from '../../lib/utils';
import { DateTile } from '../ui/DateTile';
import { entryTitle, prepWords } from './calendarWords';
import { DRAFT_LINES, EntryMark, PREP_OUTLINE, SessionLines } from './EntryParts';
import { WEEKDAY_INK, weekdayVars } from './MonthGrid';

interface WeekDaysProps {
  days: string[];
  entriesByDay: Map<string, CalendarEntry[]>;
  onOpenDay: (day: string) => void;
}

function WeekEntry({ entry }: { entry: CalendarEntry }) {
  const { t, lang } = useLanguage();
  const { event } = entry;
  return (
    <Link
      to={`/events/${event.id}`}
      data-calendar-entry={entry.kind}
      title={entryTitle(entry, t, lang)}
      style={toneVars(event.header_color) as CSSProperties}
      className={cn(
        'relative block overflow-hidden rounded-lg py-2 pr-2 text-xs transition-[transform,filter,background-color] duration-200 ease-snap active:scale-[0.98]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 dark:focus-visible:ring-gold-300',
        entry.kind === 'prep' ? cn('pl-2.5', PREP_OUTLINE) : cn('pl-3 hover:brightness-95 dark:hover:brightness-125', TONE_CHIP)
      )}
    >
      {entry.kind === 'event' && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1 bg-[color:var(--tone-bar)] dark:bg-[color:var(--tone-bar-dark)]" />}
      {event.status === 'draft' && <span aria-hidden="true" className={cn('absolute inset-0', DRAFT_LINES)} />}
      <span className="relative block">
        {entry.kind === 'prep' && (
          <span className="flex items-center gap-1 font-bold">
            <EntryMark entry={entry} /> <span className="min-w-0 break-words">{prepLabel(entry, prepWords(t))}</span>
          </span>
        )}
        <span className={cn('flex items-start gap-1 leading-snug', entry.kind === 'event' && 'font-bold')}>
          {entry.kind === 'event' && <EntryMark entry={entry} className="mt-0.5 h-3 w-3" />}
          <span className="line-clamp-3 min-w-0 break-words">{event.name}</span>
        </span>
        {entry.kind === 'event' && entry.dayCount > 1 && (
          <span className="mt-0.5 block text-[11px]">{fillTemplate(t('calendar.dayOf'), { n: entry.dayIndex, total: entry.dayCount })}</span>
        )}
        <SessionLines entry={entry} compact />
      </span>
      {event.status === 'draft' && <span className="sr-only">{t('eventStatus.draft')}</span>}
    </Link>
  );
}

/** Seven days side by side; on a phone, one under the other */
export function WeekDays({ days, entriesByDay, onOpenDay }: WeekDaysProps) {
  const { t, lang } = useLanguage();
  const open = (day: string) => fillTemplate(t('calendar.openDay'), { date: formatDate(day, lang, 'EEEE d MMMM') });
  return (
    <>
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-card max-md:hidden dark:border-slate-800 dark:bg-slate-900">
        <div className="grid grid-cols-7">
          {days.map((day, i) => {
            const today = isToday(parseISO(day));
            const entries = entriesByDay.get(day) ?? [];
            return (
              <div
                key={day}
                data-calendar-day={day}
                className={cn(
                  'min-h-[24rem] min-w-0 border-r border-slate-200/80 last:border-r-0 dark:border-slate-800',
                  today ? 'bg-gold-50/80 dark:bg-gold-950/25' : i > 4 && 'bg-slate-50/80 dark:bg-slate-950/30'
                )}
              >
                <button
                  type="button"
                  onClick={() => onOpenDay(day)}
                  aria-label={open(day)}
                  aria-current={today ? 'date' : undefined}
                  style={weekdayVars(day)}
                  className="flex w-full flex-col items-center gap-1 border-b border-slate-200/80 py-2.5 transition-colors hover:bg-slate-100/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-navy-500 dark:border-slate-800 dark:hover:bg-slate-800/60 dark:focus-visible:ring-gold-300"
                >
                  <span className={cn('text-xs font-bold', WEEKDAY_INK)}>{formatDate(day, lang, 'EEE')}</span>
                  <span
                    className={cn(
                      'inline-flex h-9 min-w-9 items-center justify-center rounded-full px-1 text-lg font-extrabold tabular-nums',
                      today ? 'bg-gold-400 text-navy-950' : 'text-slate-800 dark:text-slate-100'
                    )}
                  >
                    {formatDate(day, lang, 'd')}
                  </span>
                </button>
                <div className="space-y-1.5 p-1.5">
                  {entries.map((entry) => <WeekEntry key={entry.key} entry={entry} />)}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <ul className="divide-y divide-slate-200/80 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-card md:hidden dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
        {days.map((day) => {
          const today = isToday(parseISO(day));
          const entries = entriesByDay.get(day) ?? [];
          return (
            <li key={day} className={cn('flex gap-3 px-3', entries.length > 0 ? 'py-3' : 'items-center py-1.5', today && 'bg-gold-50/80 dark:bg-gold-950/25')}>
              <button
                type="button"
                onClick={() => onOpenDay(day)}
                aria-label={open(day)}
                aria-current={today ? 'date' : undefined}
                className={cn('shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 dark:focus-visible:ring-gold-300', entries.length > 0 ? 'self-start' : 'flex min-h-10 w-full items-center')}
              >
                {entries.length > 0 ? (
                  <DateTile day={day} size="sm" />
                ) : (
                  // A day with nothing on it takes one slim line
                  <span className="flex items-center gap-3 text-sm">
                    <span className="flex w-11 justify-center text-base font-bold tabular-nums text-slate-600 dark:text-slate-300">{formatDate(day, lang, 'd')}</span>
                    <span style={weekdayVars(day)} className={cn('text-xs font-bold', WEEKDAY_INK)}>{formatDate(day, lang, 'EEEE')}</span>
                  </span>
                )}
              </button>
              {entries.length > 0 && (
                <div className="min-w-0 flex-1 space-y-1.5">
                  {entries.map((entry) => <WeekEntry key={entry.key} entry={entry} />)}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
