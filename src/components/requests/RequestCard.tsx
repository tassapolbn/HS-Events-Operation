import type { CSSProperties, ReactNode } from 'react';
import { CalendarDays, Inbox, MapPin } from 'lucide-react';
import { useLanguage } from '../../i18n';
import { bangkokDayTime } from '../../lib/calendarDays';
import { departmentIcon } from '../../lib/constants';
import { scheduleLabel, scheduleRange } from '../../lib/requestSchedule';
import { toneVars } from '../../lib/tone';
import { cn } from '../../lib/utils';
import type { Department, DepartmentRequest } from '../../types';
import { PriorityBadge, TaskStatusBadge } from '../ui/Badge';
import { CampusBadge } from '../ui/CampusBadge';
import { Card, CardLink } from '../ui/Card';
import { DateTile } from '../ui/DateTile';
import { DueChip } from './DueChip';

interface RequestCardProps {
  request: DepartmentRequest;
  /** Whose work it is. Left out where every request is the same department's: then the day it starts leads. */
  department?: Department;
  now: number;
  /** Place on the page, for the entrance */
  index?: number;
  /** Over and done with: it steps back until it is pointed at */
  quiet?: boolean;
  /** Buttons after the status, such as Archive */
  actions?: ReactNode;
}

/** One department request in a list. The whole card opens it. */
export function RequestCard({ request, department, now, index = 0, quiet, actions }: RequestCardProps) {
  const { t, lang, deptName } = useLanguage();
  const Icon = department ? departmentIcon(department.icon) : Inbox;
  const due = request.due_at || request.due_date;
  const when = scheduleRange(request.setup_datetime, due, lang);
  const day = bangkokDayTime(request.setup_datetime)?.day ?? (request.due_at ? bangkokDayTime(request.due_at)?.day : request.due_date);
  return (
    <Card
      interactive
      style={{ ...(toneVars(department?.color) as CSSProperties), animationDelay: `${Math.min(index, 7) * 40}ms` }}
      className={cn('flex animate-page-in gap-3.5 p-4 sm:gap-4 sm:p-5', quiet && 'opacity-75 focus-within:opacity-100 hover:opacity-100')}
    >
      {!department && day ? (
        <DateTile day={day} size="sm" />
      ) : (
        <span
          aria-hidden="true"
          title={department && deptName(department)}
          className={cn(
            'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ring-black/5 dark:ring-white/10',
            // The whole card fades when it is quiet: the deeper shade keeps the icon clear on it
            quiet ? 'bg-[color:var(--tone-ink)] text-white' : 'bg-[color:var(--tone)] text-[color:var(--tone-icon)]'
          )}
        >
          <Icon className="h-5 w-5" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start gap-x-3 gap-y-1.5">
          {/* On a phone the chips take a line of their own, so the title keeps the whole width */}
          <h3 className="min-w-0 basis-full text-[1.0625rem] font-bold leading-snug text-slate-900 dark:text-white sm:flex-1 sm:basis-0">
            <CardLink to={`/requests/${request.id}`}>{request.title}</CardLink>
          </h3>
          <div className="flex flex-wrap items-center gap-1.5">
            <DueChip request={request} now={now} />
            <PriorityBadge priority={request.priority} />
            <TaskStatusBadge status={request.status} />
            <span className="max-sm:hidden"><CampusBadge campus={request.campus} /></span>
            {actions && <span className="relative z-10">{actions}</span>}
          </div>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.8125rem] leading-snug text-slate-500 dark:text-slate-400">
          {/* Without a department only the phone has something here: the campus */}
          <span className={cn('inline-flex flex-wrap items-center gap-x-2 max-sm:basis-full', !department && 'sm:hidden')}>
            {department && <span className="font-semibold text-[color:var(--tone-ink)] dark:text-[color:var(--tone-ink-dark)]">{deptName(department)}</span>}
            <span className="sm:hidden"><CampusBadge campus={request.campus} /></span>
          </span>
          {when && (
            <span
              className="inline-flex items-center gap-1.5 tabular-nums"
              title={[
                request.setup_datetime && `${t('requests.setupTime')}: ${scheduleLabel(request.setup_datetime, lang)}`,
                due && `${t('requests.dueDate')}: ${scheduleLabel(due, lang)}`
              ].filter(Boolean).join('\n')}
            >
              <CalendarDays aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> {when}
            </span>
          )}
          {request.location && (
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <MapPin aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> {request.location}
            </span>
          )}
          {request.reference && <span title={t('requests.reference')}>{request.reference}</span>}
        </div>
      </div>
    </Card>
  );
}
