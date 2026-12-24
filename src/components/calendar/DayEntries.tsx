import type { CSSProperties, ReactNode } from 'react';
import { CalendarDays, MapPin } from 'lucide-react';
import { useLanguage } from '../../i18n';
import type { CalendarEntry } from '../../lib/calendarDays';
import { toneVars } from '../../lib/tone';
import { cn, fillTemplate, formatTime } from '../../lib/utils';
import type { EventStatus } from '../../types';
import { EventStatusBadge } from '../ui/Badge';
import { Card, CardLink } from '../ui/Card';
import { ListSkeleton } from '../ui/Skeleton';
import { PrepLabel, SessionLines } from './EntryParts';

interface DayEntriesProps {
  entries: CalendarEntry[];
  loading: boolean;
  /** Under "nothing on this day", such as a button to add something */
  action?: ReactNode;
}

/** One day's programme, in the order it happens */
export function DayEntries({ entries, loading, action }: DayEntriesProps) {
  const { t, lang } = useLanguage();
  if (loading && entries.length === 0) return <ListSkeleton rows={2} />;
  if (entries.length === 0) {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-dashed border-slate-300 px-4 py-4 text-sm text-slate-600 dark:border-slate-700 dark:text-slate-300">
        <CalendarDays aria-hidden="true" className="h-5 w-5 shrink-0 text-slate-400 dark:text-slate-500" />
        <span className="flex-1">{t('calendar.noEvents')}</span>
        {action}
      </div>
    );
  }
  return (
    <ul className="space-y-2.5">
      {entries.map((entry, i) => {
        const { event } = entry;
        const ends = entry.kind === 'event' && entry.dayIndex === entry.dayCount && event.event_finish ? formatTime(event.event_finish, lang) : null;
        return (
          <li key={entry.key} data-calendar-entry={entry.kind}>
            <Card
              interactive
              style={{ ...(toneVars(event.header_color) as CSSProperties), animationDelay: `${Math.min(i, 7) * 40}ms` }}
              className="flex animate-page-in items-start gap-3 p-3.5 sm:gap-4 sm:p-4"
            >
              <div className="w-12 shrink-0 pt-px text-center tabular-nums">
                <p className={cn('text-sm font-extrabold', entry.time ? 'text-slate-800 dark:text-white' : 'text-slate-400 dark:text-slate-500')}>{entry.time ?? '–'}</p>
                {ends && <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{ends}</p>}
              </div>
              {/* The event's colour; broken into dashes on a day that is only for preparing */}
              <span
                aria-hidden="true"
                className={cn(
                  'w-1 shrink-0 self-stretch rounded-full',
                  entry.kind === 'prep'
                    ? 'bg-[repeating-linear-gradient(180deg,var(--tone-bar)_0_6px,transparent_6px_10px)] dark:bg-[repeating-linear-gradient(180deg,var(--tone-bar-dark)_0_6px,transparent_6px_10px)]'
                    : 'bg-[color:var(--tone-bar)] dark:bg-[color:var(--tone-bar-dark)]'
                )}
              />
              <div className="min-w-0 flex-1">
                <PrepLabel entry={entry} className="mb-0.5 text-[13px] text-[color:var(--tone-ink)] dark:text-[color:var(--tone-ink-dark)]" />
                <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                  <h3 className="min-w-0 basis-full text-[0.9375rem] font-bold leading-snug text-slate-900 dark:text-white sm:flex-1 sm:basis-0">
                    <CardLink to={`/events/${event.id}`}>{event.name}</CardLink>
                  </h3>
                  <EventStatusBadge status={event.status as EventStatus} />
                </div>
                {(event.location || (entry.kind === 'event' && entry.dayCount > 1)) && (
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {entry.kind === 'event' && entry.dayCount > 1 && (
                      <span className="font-semibold text-slate-600 dark:text-slate-300">{fillTemplate(t('calendar.dayOf'), { n: entry.dayIndex, total: entry.dayCount })}</span>
                    )}
                    {event.location && (
                      <span className="inline-flex min-w-0 items-center gap-1">
                        <MapPin aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{event.location}</span>
                      </span>
                    )}
                  </p>
                )}
                <SessionLines entry={entry} />
              </div>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
