import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { useLanguage } from '../../i18n';
import { departmentIcon } from '../../lib/constants';
import { eventCoversDay } from '../../lib/eventDays';
import { jobCount } from '../../lib/jobCount';
import { TONE_CHIP, toneOf, toneVars } from '../../lib/tone';
import { cn, fillTemplate, formatDateRange } from '../../lib/utils';
import type { Department, EventWithTasks } from '../../types';
import { EventStatusBadge } from '../ui/Badge';
import { CampusBadge } from '../ui/CampusBadge';
import { Card, CardLink } from '../ui/Card';
import { DateTile } from '../ui/DateTile';
import { ProgressBar } from '../ui/Progress';
import { DistanceChip } from './DistanceChip';

interface EventCardProps {
  event: EventWithTasks;
  departments: Department[];
  today: string;
  /** Without the departments, for the Dashboard */
  compact?: boolean;
  /** Buttons after the status, such as Archive */
  actions?: ReactNode;
  /** Place on the page, for the entrance: the first cards arrive one after the other */
  index?: number;
  /** Over and done with: it steps back until it is pointed at */
  quiet?: boolean;
}

/** One event in a list. The whole card opens it; its own colour runs down the side. */
export function EventCard({ event, departments, today, compact, actions, index = 0, quiet }: EventCardProps) {
  const { t, lang, deptName } = useLanguage();
  const href = `/events/${event.id}`;
  const { done, total: jobs } = jobCount(event.event_tasks);
  const summary = departments
    .map((dept) => ({ dept, ...jobCount(event.event_tasks.filter((task) => task.department_id === dept.id)) }))
    .filter((item) => item.total > 0);
  const facts = [formatDateRange(event.event_date, event.end_date, lang), event.location, t(`categories.${event.category}` as never)].filter(Boolean);

  return (
    <Card
      interactive
      style={{ animationDelay: `${Math.min(index, 7) * 40}ms` }}
      className={cn(
        'flex animate-page-in gap-3.5 overflow-hidden p-4 pl-5 sm:gap-4 sm:p-5 sm:pl-6',
        quiet && 'opacity-75 focus-within:opacity-100 hover:opacity-100'
      )}
    >
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5" style={{ backgroundColor: toneOf(event.header_color).solid }} />
      <DateTile day={eventCoversDay(event, today) ? today : event.event_date} size={compact ? 'sm' : 'md'} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start gap-x-3 gap-y-1.5">
          <h3 className="min-w-0 basis-full text-[1.0625rem] font-bold leading-snug text-slate-900 dark:text-white sm:flex-1 sm:basis-0">
            <CardLink to={href}>{event.name}</CardLink>
          </h3>
          <div className="flex flex-wrap items-center gap-1.5">
            <DistanceChip event={event} today={today} />
            <CampusBadge campus={event.campus} />
            <EventStatusBadge status={event.status} />
            {actions && <span className="relative z-10">{actions}</span>}
          </div>
        </div>
        <p className="mt-1 text-[0.8125rem] leading-snug text-slate-500 dark:text-slate-400 sm:mt-0.5">{facts.join(' · ')}</p>

        {jobs === 0 ? (
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{t('events.noJobsYet')}</p>
        ) : (
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2.5">
            <div className="flex w-full max-w-[20rem] items-center gap-3">
              <ProgressBar
                value={done}
                max={jobs}
                color={event.header_color}
                label={fillTemplate(t('events.jobsDoneOf'), { done, total: jobs })}
                className="flex-1"
              />
              <span
                aria-hidden="true"
                className={cn(
                  'inline-flex items-center gap-1 text-xs font-bold tabular-nums',
                  done === jobs ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-300'
                )}
              >
                {done === jobs && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                {done}/{jobs}
              </span>
            </div>
            {!compact && (
              <>
                {/* Each chip leads where the card leads, so that it can say its department's name under the pointer */}
                <div aria-hidden="true" className="relative z-10 flex flex-wrap gap-1.5">
                  {summary.map(({ dept, total, done: deptDone }) => {
                    const Icon = departmentIcon(dept.icon);
                    const complete = deptDone === total;
                    return (
                      <Link
                        key={dept.id}
                        to={href}
                        tabIndex={-1}
                        title={`${deptName(dept)}: ${deptDone}/${total}`}
                        style={toneVars(dept.color) as CSSProperties}
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums',
                          complete ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' : TONE_CHIP
                        )}
                      >
                        <Icon className="h-3 w-3" />
                        {complete ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : `${deptDone}/${total}`}
                      </Link>
                    );
                  })}
                </div>
                <span className="sr-only">{summary.map(({ dept, total, done: deptDone }) => `${deptName(dept)} ${deptDone}/${total}`).join(', ')}</span>
              </>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}
