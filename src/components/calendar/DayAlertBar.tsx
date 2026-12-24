import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BellRing, Wrench, X } from 'lucide-react';
import { useLanguage } from '../../i18n';
import { prepLabel, type CalendarEntry, type DayAlert } from '../../lib/calendarDays';
import { toneVars } from '../../lib/tone';
import { cn, fillTemplate } from '../../lib/utils';
import { prepWords } from './calendarWords';

/** How many items a day lists before "+n more" */
const MAX_PER_DAY = { app: 4, board: 6 };

/**
 * "Today: Yearbook Photoshoot, Tomorrow: Setup · Wai Khru".
 *
 * One row for each day, the names lined up under each other. On a phone each
 * day is a single line that can be swiped, so the bar never pushes the page
 * down. The back office shows it under the top bar, where each item opens its
 * event. The display board shows it larger, above the work, as plain text.
 */
export function DayAlertBar({
  alerts,
  size = 'app',
  linkFor,
  moreHref,
  onHide,
  extra
}: {
  alerts: DayAlert[];
  size?: 'app' | 'board';
  /** Where an item leads. Without it the items are plain text. */
  linkFor?: (entry: CalendarEntry) => string;
  /** Where "+n more" leads */
  moreHref?: string;
  onHide?: () => void;
  /** One more row on the board, in the same two columns: what it is about, and its items */
  extra?: { label: ReactNode; items: ReactNode } | null;
}) {
  const { t } = useLanguage();
  if (alerts.length === 0 && !extra) return null;
  const board = size === 'board';
  const words = prepWords(t);

  const item = (entry: CalendarEntry): ReactNode => {
    const prep = entry.kind === 'prep';
    const dayOf =
      entry.kind === 'event' && entry.dayCount > 1
        ? fillTemplate(t('calendar.dayOf'), { n: entry.dayIndex, total: entry.dayCount })
        : null;
    const content = (
      <>
        {prep ? (
          <Wrench className={cn('shrink-0', board ? 'h-4 w-4' : 'h-3.5 w-3.5')} aria-hidden="true" />
        ) : (
          <span
            aria-hidden="true"
            className={cn('shrink-0 rounded-full bg-[color:var(--tone-bar)]', board ? 'h-4 w-1' : 'h-3.5 w-[3px] dark:bg-[color:var(--tone-bar-dark)]')}
          />
        )}
        <span className="min-w-0">
          {prep && <span className="font-semibold">{prepLabel(entry, words)} · </span>}
          <span className="font-bold">{entry.event.name}</span>
          {dayOf && <span className="font-medium opacity-75"> ({dayOf})</span>}
          {entry.time && <span className="font-semibold tabular-nums opacity-75"> {entry.time}</span>}
        </span>
      </>
    );
    const className = cn('inline-flex items-center gap-1.5 max-sm:shrink-0', prep && 'text-amber-800', prep && !board && 'dark:text-amber-200');
    const style = toneVars(entry.event.header_color) as CSSProperties;
    const href = linkFor?.(entry);
    return href ? (
      <Link
        key={entry.key}
        to={href}
        data-day-alert-item={entry.kind}
        style={style}
        className={cn(className, 'rounded underline-offset-2 max-sm:py-1.5 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 dark:focus-visible:ring-gold-400')}
      >
        {content}
      </Link>
    ) : (
      <span key={entry.key} data-day-alert-item={entry.kind} style={style} className={className}>
        {content}
      </span>
    );
  };

  const line = cn(
    'flex min-w-0 items-center gap-y-1 sm:flex-wrap',
    'max-sm:swipe-line max-sm:overflow-x-auto max-sm:whitespace-nowrap max-sm:pr-7',
    board ? 'gap-x-5 py-0.5' : 'gap-x-4'
  );
  const days = alerts.map((alert) => {
    const shown = alert.entries.slice(0, MAX_PER_DAY[size]);
    const more = alert.entries.length - shown.length;
    const today = alert.offset === 0;
    return (
      <div key={alert.day} data-day-alert={today ? 'today' : 'tomorrow'} className="contents">
        <span
          className={cn(
            'justify-self-start whitespace-nowrap rounded-md font-extrabold uppercase tracking-wide',
            board ? 'px-2.5 py-1 text-sm' : 'px-1.5 py-0.5 text-[11px]',
            today ? 'bg-gold-400 text-navy-900' : 'bg-navy-800 text-white dark:bg-navy-600'
          )}
        >
          {today ? t('dayAlerts.today') : t('dayAlerts.tomorrow')}
        </span>
        <div className={line}>
          {shown.map(item)}
          {more > 0 &&
            (moreHref ? (
              <Link to={moreHref} className="shrink-0 font-semibold max-sm:py-1.5 text-navy-700 underline-offset-2 hover:underline dark:text-gold-300">
                {fillTemplate(t('dayAlerts.more'), { n: more })}
              </Link>
            ) : (
              <span className="shrink-0 font-semibold text-slate-500">{fillTemplate(t('dayAlerts.more'), { n: more })}</span>
            ))}
        </div>
      </div>
    );
  });
  const grid = 'grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3';

  if (board) {
    return (
      <section
        aria-label={t('dayAlerts.label')}
        data-day-alerts
        className="flex min-w-0 items-center gap-3 rounded-2xl border border-gold-300 bg-white px-3.5 py-2.5 text-base text-navy-900 shadow-card sm:px-4"
      >
        <span className="hidden h-9 w-9 shrink-0 items-center justify-center self-start rounded-xl bg-gold-400 text-navy-900 sm:flex">
          <BellRing className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className={cn(grid, 'gap-y-1.5')}>
          {days}
          {extra && (
            <div data-day-alert="extra" className="contents">
              {extra.label}
              <div className={cn(line, '!gap-x-2')}>{extra.items}</div>
            </div>
          )}
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label={t('dayAlerts.label')}
      data-day-alerts
      className="no-print border-b border-gold-200 bg-gold-50 text-sm text-navy-900 dark:border-gold-900/50 dark:bg-gold-950/30 dark:text-gold-50"
    >
      <div className="mx-auto flex max-w-7xl items-start gap-2.5 px-4 py-1 sm:py-2 lg:px-8">
        <BellRing className="mt-0.5 hidden h-4 w-4 shrink-0 text-gold-600 dark:text-gold-400 sm:block" aria-hidden="true" />
        <div className={cn(grid, 'sm:gap-y-1.5')}>{days}</div>
        {onHide && (
          <button
            type="button"
            onClick={onHide}
            title={t('dayAlerts.hide')}
            aria-label={t('dayAlerts.hide')}
            className="relative -mr-1.5 shrink-0 rounded-lg p-1.5 text-gold-700 before:absolute before:-inset-2 before:content-[''] sm:-my-1 transition-colors hover:bg-gold-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 dark:text-gold-300 dark:hover:bg-gold-900/40"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    </section>
  );
}
