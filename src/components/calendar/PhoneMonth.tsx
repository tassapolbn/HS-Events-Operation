import { useMemo, type CSSProperties } from 'react';
import { isSameMonth, isToday, parseISO } from 'date-fns';
import { useLanguage } from '../../i18n';
import type { CalendarEntry } from '../../lib/calendarDays';
import { weekSlots } from '../../lib/calendarWeeks';
import { toneVars } from '../../lib/tone';
import { cn, fillTemplate, formatDate } from '../../lib/utils';
import { inWeeks, WEEKDAY_INK, weekdayVars } from './MonthGrid';

interface PhoneMonthProps {
  days: string[];
  month: Date;
  entriesByDay: Map<string, CalendarEntry[]>;
  /** The day whose programme is listed under the month */
  chosen: string;
  onChoose: (day: string) => void;
}

/**
 * The month on a phone. A day is too narrow for a name there, so it shows a
 * line in each event's colour, and the names are read under the month.
 */
export function PhoneMonth({ days, month, entriesByDay, chosen, onChoose }: PhoneMonthProps) {
  const { t, lang } = useLanguage();
  const weeks = useMemo(() => inWeeks(days).map((week) => weekSlots(week, entriesByDay)), [days, entriesByDay]);
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-card dark:border-slate-800 dark:bg-slate-900">
      <div aria-hidden="true" className="grid grid-cols-7">
        {days.slice(0, 7).map((day) => (
          <div key={day} style={weekdayVars(day)} className={cn('py-1.5 text-center text-[11px] font-bold', WEEKDAY_INK)}>
            {formatDate(day, lang, lang === 'th' ? 'EEEEEE' : 'EEE')}
          </div>
        ))}
      </div>
      {weeks.map((week) => (
        <div key={week[0].day} className="relative">
          <div className="grid grid-cols-7">
            {week.map(({ day }) => {
              const date = parseISO(day);
              const today = isToday(date);
              const active = day === chosen;
              const count = entriesByDay.get(day)?.length ?? 0;
              const label = formatDate(day, lang, 'EEEE d MMMM');
              return (
                <button
                  key={day}
                  type="button"
                  data-calendar-day={day}
                  onClick={() => onChoose(day)}
                  aria-pressed={active}
                  aria-current={today ? 'date' : undefined}
                  aria-label={count > 0 ? fillTemplate(t('calendar.dayWith'), { date: label, n: count }) : label}
                  className={cn(
                    'flex h-14 items-start justify-center rounded-xl pt-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-navy-500 dark:focus-visible:ring-gold-300',
                    active && 'bg-navy-50 ring-2 ring-inset ring-navy-700 dark:bg-slate-800 dark:ring-gold-400'
                  )}
                >
                  <span
                    className={cn(
                      'inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-sm tabular-nums',
                      today
                        ? 'bg-gold-400 font-extrabold text-navy-950'
                        : isSameMonth(date, month)
                          ? 'font-semibold text-slate-800 dark:text-slate-100'
                          : 'text-slate-400 dark:text-slate-500'
                    )}
                  >
                    {formatDate(day, lang, 'd')}
                  </span>
                </button>
              );
            })}
          </div>
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-8 grid grid-cols-7 gap-y-0.5" style={{ gridAutoRows: 4 }}>
            {week.flatMap(({ slots }, i) =>
              slots.map((slot, line) =>
                slot && slot !== 'covered' ? (
                  <span
                    key={slot.entry.key}
                    style={{ ...(toneVars(slot.entry.event.header_color) as CSSProperties), gridColumn: `${i + 1} / span ${slot.span}`, gridRow: line + 1 }}
                    className={cn(
                      slot.fromBefore ? 'rounded-l-none' : 'ml-2 rounded-l-full',
                      slot.toAfter ? 'rounded-r-none' : 'mr-2 rounded-r-full',
                      slot.entry.kind === 'prep'
                        ? 'bg-[repeating-linear-gradient(90deg,var(--tone-bar)_0_4px,transparent_4px_7px)] dark:bg-[repeating-linear-gradient(90deg,var(--tone-bar-dark)_0_4px,transparent_4px_7px)]'
                        : 'bg-[color:var(--tone-bar)] dark:bg-[color:var(--tone-bar-dark)]'
                    )}
                  />
                ) : null
              )
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
