import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { CalendarPlus, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import {
  addDays, addMonths, addWeeks, eachDayOfInterval, endOfMonth, endOfWeek,
  format, parseISO, startOfMonth, startOfWeek
} from 'date-fns';
import { calendarQuery, useCalendarData } from '../hooks/useCalendar';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { useSwipe } from '../hooks/useSwipe';
import { useAuth } from '../contexts/AuthContext';
import { useCampus } from '../contexts/CampusContext';
import { useLanguage } from '../i18n';
import { Button } from '../components/ui/Button';
import { LoadProblem } from '../components/ui/LoadProblem';
import { Segmented } from '../components/ui/Segmented';
import { buildCalendarDays } from '../lib/calendarDays';
import { CalendarFeedModal } from '../components/calendar/CalendarFeedModal';
import { DayEntries } from '../components/calendar/DayEntries';
import { MonthGrid } from '../components/calendar/MonthGrid';
import { PhoneMonth } from '../components/calendar/PhoneMonth';
import { WeekDays } from '../components/calendar/WeekDays';
import { cn, formatDate } from '../lib/utils';

type ViewMode = 'month' | 'week' | 'day';

const VIEWS: ViewMode[] = ['month', 'week', 'day'];
const MONDAY_FIRST = { weekStartsOn: 1 } as const;
const dayKey = (date: Date) => format(date, 'yyyy-MM-dd');

function rangeOf(view: ViewMode, cursor: Date): { from: Date; to: Date } {
  if (view === 'month') return { from: startOfWeek(startOfMonth(cursor), MONDAY_FIRST), to: endOfWeek(endOfMonth(cursor), MONDAY_FIRST) };
  if (view === 'week') return { from: startOfWeek(cursor, MONDAY_FIRST), to: endOfWeek(cursor, MONDAY_FIRST) };
  return { from: cursor, to: cursor };
}

function moved(view: ViewMode, cursor: Date, step: 1 | -1): Date {
  return view === 'month' ? addMonths(cursor, step) : view === 'week' ? addWeeks(cursor, step) : addDays(cursor, step);
}

/** Left and right belong to a field, a row of tabs or an open window before they belong to the page */
function isBusyWithArrows(target: EventTarget | null): boolean {
  if (document.querySelector('[role="dialog"], [role="menu"]')) return true;
  return target instanceof HTMLElement && (target.isContentEditable || !!target.closest('input, textarea, select, [role="tablist"]'));
}

export function CalendarPage() {
  const { t, lang } = useLanguage();
  const { campusFilter } = useCampus();
  const { isEventsTeam } = useAuth();
  const queryClient = useQueryClient();
  const wide = useMediaQuery('(min-width: 640px)');
  const [view, setView] = useState<ViewMode>('month');
  const [cursor, setCursor] = useState(new Date());
  // The day read under the month on a phone, once someone has pressed one
  const [pressed, setPressed] = useState<string | null>(null);
  // Which side the next days come in from; nothing slides when the page opens
  const [from, setFrom] = useState<'next' | 'prev' | null>(null);
  // The Google Calendar links
  const [feedOpen, setFeedOpen] = useState(false);

  // Every day an event runs, its sessions, and the setup days before it.
  // The calendar is a record of what happened, so archived events stay on it.
  const range = useMemo(() => rangeOf(view, cursor), [view, cursor]);
  const first = dayKey(range.from);
  const last = dayKey(range.to);
  const { data, isPending, isPlaceholderData, isFetching, refetch } = useCalendarData(first, last, campusFilter);
  const loading = isPending || isPlaceholderData;
  // Nothing is being read, and these days are still not known
  const failed = !isFetching && (!data || isPlaceholderData);
  const entriesByDay = useMemo(
    () => buildCalendarDays(data?.events ?? [], data?.sessions ?? [], first, last),
    [data, first, last]
  );
  const days = useMemo(() => eachDayOfInterval({ start: parseISO(first), end: parseISO(last) }).map(dayKey), [first, last]);

  const goTo = useCallback((date: Date, slide: 'next' | 'prev' | null) => {
    setFrom(slide);
    setPressed(null);
    setCursor(date);
  }, []);
  const move = useCallback((step: 1 | -1) => goTo(moved(view, cursor, step), step === 1 ? 'next' : 'prev'), [goTo, view, cursor]);
  const openDay = (day: string) => {
    goTo(parseISO(day), null);
    setView('day');
  };
  const goToToday = () => {
    const today = new Date();
    goTo(today, dayKey(today) > last ? 'next' : dayKey(today) < first ? 'prev' : null);
  };

  // Read the next or previous page of the calendar as soon as someone reaches for its arrow
  const readAhead = (step: 1 | -1) => {
    const next = rangeOf(view, moved(view, cursor, step));
    void queryClient.prefetchQuery({ ...calendarQuery(dayKey(next.from), dayKey(next.to), campusFilter), staleTime: 30_000 });
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
      if (!step || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || isBusyWithArrows(event.target)) return;
      event.preventDefault();
      move(step);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [move]);
  const swipe = useSwipe({ onLeft: () => move(1), onRight: () => move(-1) });

  // On a phone the month always has one day open: the one pressed, else today, else the first with something on it
  const month = format(cursor, 'yyyy-MM');
  const inMonth = (day: string) => day.startsWith(month);
  const today = dayKey(new Date());
  const chosen = pressed ?? (inMonth(today) ? today : days.find((day) => inMonth(day) && entriesByDay.has(day)) ?? `${month}-01`);

  const changeView = (next: ViewMode) => {
    // The week or day around what was being looked at
    if (view === 'month' && !wide) setCursor(parseISO(chosen));
    setPressed(null);
    setFrom(null);
    setView(next);
  };

  const title =
    view === 'month'
      ? formatDate(cursor, lang, 'MMMM yyyy')
      : view === 'week'
        ? `${formatDate(range.from, lang, 'd MMM')} – ${formatDate(range.to, lang, 'd MMM yyyy')}`
        : formatDate(cursor, lang, 'EEEE d MMMM yyyy');
  const slide = from === 'next' ? 'animate-month-next' : from === 'prev' ? 'animate-month-prev' : 'animate-fade-in';
  const newOn = (day: string) => isEventsTeam && (
    <Link
      to={`/events/new?date=${day}`}
      className="relative inline-flex shrink-0 items-center gap-1 rounded-lg px-1.5 py-1 text-sm font-bold text-navy-700 before:absolute before:-inset-y-1.5 before:inset-x-0 before:content-[''] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 dark:text-gold-400"
    >
      <Plus aria-hidden="true" className="h-4 w-4" /> {t('events.newEvent')}
    </Link>
  );
  const arrow = 'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-600 transition-[background-color,color,transform] hover:bg-slate-200/70 hover:text-slate-900 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white dark:focus-visible:ring-gold-300';

  return (
    <div className="animate-page-in space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight text-navy-800 dark:text-white lg:text-3xl">{t('calendar.title')}</h1>
        <Button variant="outline" size="sm" onClick={() => setFeedOpen(true)} data-calendar-feed-button>
          <CalendarPlus className="h-4 w-4" /> {t('calendarFeed.button')}
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {/* The arrows stay where they are however long the month's name is, so they can be pressed again and again */}
        <div className="flex min-w-0 items-center max-sm:order-last max-sm:w-full max-sm:justify-between">
          <button type="button" onClick={() => move(-1)} onPointerEnter={() => readAhead(-1)} onFocus={() => readAhead(-1)} aria-label={t('common.previous')} className={cn(arrow, '-ml-2')}>
            <ChevronLeft aria-hidden="true" className="h-5 w-5" />
          </button>
          <button type="button" onClick={() => move(1)} onPointerEnter={() => readAhead(1)} onFocus={() => readAhead(1)} aria-label={t('common.next')} className={cn(arrow, 'max-sm:order-last max-sm:-mr-2')}>
            <ChevronRight aria-hidden="true" className="h-5 w-5" />
          </button>
          <p aria-live="polite" className="min-w-0 overflow-hidden text-lg font-bold text-slate-900 dark:text-white sm:ml-2 sm:text-xl">
            <span key={`${view}|${first}`} className={cn('block truncate', slide)}>{title}</span>
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={goToToday} className="sm:ml-auto">{t('common.today')}</Button>
        <Segmented
          label={t('calendar.title')}
          value={view}
          onChange={changeView}
          options={VIEWS.map((value) => ({ value, label: t(`calendar.${value}`) }))}
          size="sm"
          className="max-sm:flex-1"
          stretch="phone"
        />
      </div>

      {failed && <LoadProblem onRetry={refetch} />}

      {/* Sideways belongs to the calendar here, or the browser would also go back a page */}
      <div key={`${view}|${first}`} hidden={failed} className={cn(slide, !wide && 'touch-pan-y touch-pinch-zoom')} {...(wide ? {} : swipe)}>
        {view === 'month' && wide && (
          <MonthGrid days={days} month={cursor} entriesByDay={entriesByDay} onOpenDay={openDay} canAdd={isEventsTeam} />
        )}
        {view === 'month' && !wide && (
          <PhoneMonth
            days={days}
            month={cursor}
            entriesByDay={entriesByDay}
            chosen={chosen}
            onChoose={(day) => {
              if (inMonth(day)) setPressed(day);
              else {
                goTo(parseISO(day), day > chosen ? 'next' : 'prev');
                setPressed(day);
              }
            }}
          />
        )}
        {view === 'week' && <WeekDays days={days} entriesByDay={entriesByDay} onOpenDay={openDay} />}
        {view === 'day' && <DayEntries entries={entriesByDay.get(first) ?? []} loading={loading} action={newOn(first)} />}
      </div>

      {view === 'month' && !wide && !failed && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">{formatDate(chosen, lang, 'EEEE d MMMM')}</h2>
            {newOn(chosen)}
          </div>
          <DayEntries key={chosen} entries={entriesByDay.get(chosen) ?? []} loading={loading} />
        </section>
      )}

      <CalendarFeedModal open={feedOpen} onClose={() => setFeedOpen(false)} />
    </div>
  );
}
