import { Link } from 'react-router-dom';
import { MonitorPlay } from 'lucide-react';
import { useRecentActivity } from '../../hooks/useAudit';
import { useLanguage } from '../../i18n';
import { activityLink, activityVerb } from '../../lib/activityLink';
import { cn, formatDateTime, timeAgo } from '../../lib/utils';
import type { AuditEntry } from '../../types';
import { Avatar } from '../ui/Avatar';
import { Card, CardBody, CardHeader, CardTitle } from '../ui/Card';

/** Tables a department changes from the display board, where nobody signs in */
const FROM_BOARD = new Set(['event_tasks', 'department_requests']);

/** What changed lately, newest first. A line leads to the thing it is about. */
export function ActivityCard({ now }: { now: number }) {
  const { t, lang } = useLanguage();
  const { data: activity } = useRecentActivity(8);

  const row = (entry: AuditEntry) => {
    const name = entry.changed_by_profile?.full_name;
    const board = !name && FROM_BOARD.has(entry.table_name);
    const subject = String(entry.new_data?.name ?? entry.new_data?.title ?? entry.old_data?.name ?? entry.old_data?.title ?? entry.table_name ?? '');
    const href = activityLink(entry);
    const content = (
      <>
        {name || !board ? (
          <Avatar name={name || '-'} size="xs" className="ring-4 ring-white dark:ring-slate-900" />
        ) : (
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 ring-4 ring-white dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-900">
            <MonitorPlay className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-[0.8125rem] leading-snug text-slate-600 dark:text-slate-300">
            <span className="font-semibold text-slate-800 dark:text-slate-100">{name ?? (board ? t('display.boardTitle') : '-')}</span>{' '}
            {t(`audit.${activityVerb(entry)}`).toLowerCase()}{' '}
            <span className="font-medium text-slate-800 dark:text-slate-100">{subject}</span>
          </span>
          <time dateTime={entry.created_at} title={formatDateTime(entry.created_at, lang)} className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
            {timeAgo(entry.created_at, lang, now)}
          </time>
        </span>
      </>
    );
    const className = 'relative flex gap-3 rounded-xl px-2 py-2';
    return (
      <li key={entry.id}>
        {href ? (
          <Link
            to={href}
            className={cn(className, 'transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 dark:hover:bg-slate-800/60 dark:focus-visible:ring-gold-400')}
          >
            {content}
          </Link>
        ) : (
          <div className={className}>{content}</div>
        )}
      </li>
    );
  };

  return (
    <Card>
      <CardHeader><CardTitle>{t('dashboard.recentActivity')}</CardTitle></CardHeader>
      <CardBody className="!px-3 !py-3">
        {!activity || activity.length === 0 ? (
          <p className="py-4 text-center text-sm text-slate-500 dark:text-slate-400">{t('dashboard.noActivity')}</p>
        ) : (
          <div className="relative">
            <span aria-hidden="true" className="absolute bottom-6 left-[1.3125rem] top-5 w-px bg-slate-200 dark:bg-slate-700" />
            <ol>{activity.map(row)}</ol>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
