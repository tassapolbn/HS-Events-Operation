import { Check, ChevronDown, MapPin } from 'lucide-react';
import { useLanguage } from '../../i18n';
import { eventCoversDay } from '../../lib/eventDays';
import type { JobGroup } from '../../lib/myJobs';
import { toneOf } from '../../lib/tone';
import { cn, fillTemplate, formatDateRange, formatTime } from '../../lib/utils';
import type { Campus, EventStatus, EventTask } from '../../types';
import { PriorityBadge, TaskStatusBadge } from '../ui/Badge';
import { CampusBadge } from '../ui/CampusBadge';
import { Card, CardLink } from '../ui/Card';
import { DateTile } from '../ui/DateTile';
import { ProgressBar } from '../ui/Progress';
import { DistanceChip } from '../events/DistanceChip';

export type MyJob = EventTask & {
  events: { id: string; name: string; event_date: string; end_date: string | null; location: string; status: string; header_color: string; campus: Campus };
};

interface JobGroupCardProps {
  group: JobGroup<MyJob>;
  today: string;
  index: number;
  /** Ticked a moment ago: still in its place, already shown as done */
  settling: Set<string>;
  onTick: (job: MyJob, done: boolean) => void;
}

/** A department's jobs for one event: what is left to do as rows with a box to tick, what is done folded away */
export function JobGroupCard({ group, today, index, settling, onTick }: JobGroupCardProps) {
  const { t, lang } = useLanguage();
  const { event, open, closed, total, past } = group;
  const done = group.done + open.filter((job) => settling.has(job.id)).length;
  const cancelled = closed.length - group.done;
  const facts = [formatDateRange(event.event_date, event.end_date, lang), event.location].filter(Boolean);

  return (
    <Card
      interactive
      style={{ animationDelay: `${Math.min(index, 7) * 40}ms` }}
      className={cn('animate-page-in overflow-hidden', past && open.length === 0 && 'opacity-75 focus-within:opacity-100 hover:opacity-100')}
    >
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5" style={{ backgroundColor: toneOf(event.header_color).solid }} />
      <div className="flex gap-3.5 p-4 pl-5 sm:gap-4 sm:px-5 sm:pl-6">
        <DateTile day={eventCoversDay(event, today) ? today : event.event_date} size="sm" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start gap-x-3 gap-y-1.5">
            <h3 className="min-w-0 basis-full text-[1.0625rem] font-bold leading-snug text-slate-900 dark:text-white sm:flex-1 sm:basis-0">
              <CardLink to={`/events/${event.id}`}>{event.name}</CardLink>
            </h3>
            <div className="flex flex-wrap items-center gap-1.5">
              <DistanceChip event={{ ...event, status: event.status as EventStatus }} today={today} />
              <CampusBadge campus={event.campus} />
            </div>
          </div>
          <p className="mt-1 text-[0.8125rem] leading-snug text-slate-500 dark:text-slate-400 sm:mt-0.5">{facts.join(' · ')}</p>
          {total > 0 && (
            <div className="mt-2.5 flex max-w-xs items-center gap-3">
              <ProgressBar value={done} max={total} color={event.header_color} label={fillTemplate(t('events.jobsDoneOf'), { done, total })} className="flex-1" />
              <span aria-hidden="true" className={cn('text-xs font-bold tabular-nums', done === total ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-300')}>
                {done}/{total}
              </span>
            </div>
          )}
        </div>
      </div>

      {open.length > 0 && (
        <ul className="border-t border-slate-100 pl-1.5 dark:border-slate-800">
          {open.map((job) => <JobRow key={job.id} job={job} done={settling.has(job.id)} onTick={onTick} />)}
        </ul>
      )}

      {closed.length > 0 && (
        <details className="group/done border-t border-slate-100 pl-1.5 dark:border-slate-800">
          <summary className="relative z-10 flex min-h-10 cursor-pointer list-none items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-navy-500 dark:text-slate-300 dark:hover:bg-slate-800/50 dark:focus-visible:ring-gold-400 [&::-webkit-details-marker]:hidden">
            {group.done > 0 && (
              <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                <Check aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={3} /> {fillTemplate(t('myDept.doneCount'), { n: group.done })}
              </span>
            )}
            {cancelled > 0 && <span>{fillTemplate(t('myDept.cancelledCount'), { n: cancelled })}</span>}
            <ChevronDown aria-hidden="true" className="ml-auto h-4 w-4 text-slate-400 transition-transform duration-200 group-open/done:rotate-180" />
          </summary>
          <ul className="animate-fade-in border-t border-slate-100 dark:border-slate-800">
            {closed.map((job) => <JobRow key={job.id} job={job} done={job.status === 'completed'} onTick={onTick} />)}
          </ul>
        </details>
      )}
    </Card>
  );
}

function JobRow({ job, done, onTick }: { job: MyJob; done: boolean; onTick: (job: MyJob, done: boolean) => void }) {
  const { t, lang } = useLanguage();
  const cancelled = job.status === 'cancelled';
  const place = job.work_location && job.work_location !== job.events.location ? job.work_location : '';
  return (
    <li className="flex items-start gap-1 border-b border-slate-100 pr-4 last:border-b-0 dark:border-slate-800/70 sm:pr-5">
      <button
        type="button"
        data-job-tick={job.id}
        disabled={cancelled}
        aria-pressed={done}
        aria-label={fillTemplate(t(done ? 'myDept.markNotDone' : 'myDept.markDone'), { name: job.title })}
        onClick={() => onTick(job, !done)}
        className="group/tick relative z-10 flex h-11 w-12 shrink-0 items-center justify-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-navy-500 disabled:cursor-default dark:focus-visible:ring-gold-400"
      >
        <span
          className={cn(
            'flex h-6 w-6 items-center justify-center rounded-full border-2 transition-[background-color,border-color,transform] duration-200 ease-snap group-active/tick:scale-90',
            done
              ? 'border-emerald-600 bg-emerald-600 text-white'
              : cancelled
                ? 'border-slate-200 dark:border-slate-700'
                : 'border-slate-400 text-transparent group-hover/tick:border-emerald-600 group-hover/tick:text-emerald-600 dark:border-slate-500 dark:group-hover/tick:border-emerald-400 dark:group-hover/tick:text-emerald-400'
          )}
        >
          {done ? (
            <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className="h-4 w-4">
              <path d="m3.5 8.4 3 3L12.5 5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={24} className="animate-check-draw" />
            </svg>
          ) : (
            !cancelled && <Check aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={3} />
          )}
        </span>
      </button>
      <div className="min-w-0 flex-1 py-3">
        <p className={cn('text-sm font-semibold leading-snug', done || cancelled ? 'text-slate-500 line-through dark:text-slate-400' : 'text-slate-800 dark:text-slate-100')}>{job.title}</p>
        {(job.start_time || place) && (
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
            {job.start_time && <span className="font-semibold tabular-nums">{formatTime(job.start_time, lang)}</span>}
            {place && <span className="inline-flex items-center gap-1"><MapPin aria-hidden="true" className="h-3.5 w-3.5" /> {place}</span>}
          </p>
        )}
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 self-center py-2">
        {(job.priority === 'high' || job.priority === 'urgent') && !done && !cancelled && <PriorityBadge priority={job.priority} />}
        {/* "Not started" is what an empty box already says */}
        {job.status !== 'not_started' && job.status !== 'completed' && !done && <TaskStatusBadge status={job.status} />}
      </div>
    </li>
  );
}
