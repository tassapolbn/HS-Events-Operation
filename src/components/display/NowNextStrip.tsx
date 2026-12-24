import type { ReactNode } from 'react';
import { CircleCheckBig } from 'lucide-react';
import { useLanguage } from '../../i18n';
import type { NowAndNext, TodaySession } from '../../lib/boardToday';
import { bangkokDayTime } from '../../lib/calendarDays';
import { toneOf } from '../../lib/tone';
import { cn, fillTemplate, formatDate, readableTextColor } from '../../lib/utils';
import { waitLabel } from '../../lib/waitLabel';
import type { DisplayDepartment } from '../../types';
import { DateTile } from '../ui/DateTile';
import { Ribbons } from '../ui/Ribbons';

type Brief = Omit<TodaySession, 'startTime'> & { startTime: string | null };

/** The school's time, whatever the screen is set to */
const time = (value: string | null) => bangkokDayTime(value)?.time ?? '';

/** More sessions at once than this and the panel would push the work off the screen */
const MOST_NOW = 3;

/**
 * What people see from the door while the board is presenting: what is on, how
 * far it is, and how long until the next one. When the day has nothing more to
 * come it looks ahead to the next work instead of leaving the place empty.
 */
export function NowNextStrip({ schedule, departments }: { schedule: NowAndNext; departments: DisplayDepartment[] }) {
  const { t, lang, deptName } = useLanguage();
  const th = lang === 'th';
  const { now, next, later } = schedule;
  if (!now.length && !next && !later) return null;

  const pill = (label: string, live = false) => (
    <span className="inline-flex items-center gap-2 rounded-full bg-gold-400 px-3.5 py-1 text-base font-extrabold text-navy-950">
      {live && <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-navy-950 motion-safe:animate-pulse" />}
      {label}
    </span>
  );

  /** Which departments still have jobs in it, in their own colours */
  const jobs = (entry: Brief): ReactNode => {
    if (entry.jobs === 0) return null;
    const open = departments.filter((dept) => entry.openCounts[dept.id] > 0);
    return (
      <div className="mt-3 flex flex-wrap gap-2">
        {open.map((dept) => (
          <span key={dept.id} className="rounded-lg px-3 py-1 text-base font-bold ring-1 ring-inset ring-white/20" style={{ backgroundColor: dept.color, color: readableTextColor(dept.color) }}>
            {deptName(dept)} <span className="ml-1 tabular-nums">{entry.openCounts[dept.id]}</span>
          </span>
        ))}
        {open.length === 0 && (
          <span className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-1 text-base font-bold text-white">
            <CircleCheckBig aria-hidden="true" className="h-5 w-5" /> {t('events.allJobsDone')}
          </span>
        )}
      </div>
    );
  };

  const summary = (entry: Brief): ReactNode => {
    // A session without a name of its own goes by the event
    const named = entry.sessionTitle && entry.sessionTitle !== entry.location;
    const about = [named ? entry.eventName : '', entry.location].filter(Boolean).join(' · ');
    return (
      <>
        <p className="flex items-baseline gap-4">
          {entry.startTime && <span className="text-3xl font-black tabular-nums leading-none tracking-tight 2xl:text-4xl">{time(entry.startTime)}</span>}
          <span className="min-w-0 text-2xl font-extrabold leading-tight [overflow-wrap:anywhere] 2xl:text-3xl">{named ? entry.sessionTitle : entry.eventName}</span>
        </p>
        {about && (
          <p className="mt-1.5 flex items-center gap-2.5 text-lg font-semibold text-white/80">
            <span aria-hidden="true" className="h-5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: toneOf(entry.color).stageBar }} />
            <span className="min-w-0 [overflow-wrap:anywhere]">{about}</span>
          </p>
        )}
        {jobs(entry)}
      </>
    );
  };

  const wait = (label: string) => <p className="shrink-0 text-2xl font-black tabular-nums leading-tight text-gold-300 sm:text-right 2xl:text-4xl">{label}</p>;

  return (
    <aside
      aria-label={th ? 'ตอนนี้และถัดไป' : 'Now and next'}
      className="relative isolate mb-4 overflow-hidden rounded-3xl bg-navy-900 text-white shadow-lift"
      style={{ backgroundImage: 'radial-gradient(120% 190% at 100% 0%, #2d5885 0%, #1a3c5e 45%, #112840 100%)' }}
    >
      <Ribbons draw />
      <div className={cn('grid', now.length > 0 && (next || later) && 'divide-white/15 max-lg:divide-y lg:grid-cols-2 lg:divide-x')}>
        {now.length > 0 && (
          <section className="min-w-0 space-y-5 p-5 sm:p-6">
            {now.slice(0, MOST_NOW).map((entry, index) => {
              const until = time(entry.endTime);
              return (
                <div key={entry.key} data-now>
                  <div className="mb-3 flex flex-wrap items-center gap-3">
                    {index === 0 && <h2>{pill(now.length > 1 ? `${th ? 'ตอนนี้' : 'Now'} · ${now.length}` : th ? 'ตอนนี้' : 'Now', true)}</h2>}
                    {until && <span className="text-lg font-bold text-gold-200">{fillTemplate(t('dashboard.until'), { time: until })}</span>}
                  </div>
                  {summary(entry)}
                  {until && (
                    <div
                      role="progressbar"
                      aria-label={th ? 'ผ่านไปแล้ว' : 'Passed'}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(entry.passed * 100)}
                      className="mt-4 h-2 overflow-hidden rounded-full bg-white/15"
                    >
                      <div className="h-full w-full rounded-full bg-gold-400 transition-transform duration-1000 ease-settle" style={{ transform: `translateX(${(entry.passed - 1) * 100}%)` }} />
                    </div>
                  )}
                </div>
              );
            })}
            {now.length > MOST_NOW && <p className="text-lg font-bold text-white/80">{fillTemplate(t('dayAlerts.more'), { n: now.length - MOST_NOW })}</p>}
          </section>
        )}
        {next && (
          <section className="min-w-0 p-5 sm:p-6" data-next>
            <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
              <div className="min-w-0 flex-[1_1_18rem]">
                <h2 className="mb-3">{pill(th ? 'ถัดไป' : 'Next')}</h2>
                {summary(next)}
              </div>
              {wait(waitLabel(next.minutes, lang))}
            </div>
          </section>
        )}
        {later && (
          <section className="min-w-0 p-5 sm:p-6" data-later>
            <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
              <div className="flex min-w-0 flex-[1_1_18rem] items-center gap-5">
                <DateTile day={later.date} className="origin-left scale-125 ring-white/20" />
                <div className="min-w-0 pl-3">
                  <div className="mb-2.5 flex flex-wrap items-center gap-3">
                    <h2>{pill(t('dashboard.comingUp'))}</h2>
                    <span className="text-lg font-semibold text-white/80">{lang === 'th' ? `วัน${formatDate(later.date, lang, "EEEE'ที่' d MMMM")}` : formatDate(later.date, lang, 'EEEE d MMMM')}</span>
                  </div>
                  {summary(later)}
                </div>
              </div>
              {wait(later.days === 1 ? t('display.tomorrow') : waitLabel(later.days * 1440, lang))}
            </div>
          </section>
        )}
      </div>
    </aside>
  );
}
