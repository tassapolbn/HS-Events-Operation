import { AlarmClock } from 'lucide-react';
import { useLanguage } from '../../i18n';
import { dueState, type DueRequest } from '../../lib/requestDue';
import { cn, fillTemplate } from '../../lib/utils';
import { Badge } from '../ui/Badge';

/** "Overdue by 2 days" in red, "Due today 16:00" in gold, "Due in 5 days" quietly. Nothing when there is no deadline. */
export function DueChip({ request, now }: { request: DueRequest; now: number }) {
  const { t } = useLanguage();
  const due = dueState(request, now);
  if (!due) return null;
  const label =
    due.kind === 'overdue'
      ? due.days === 0 ? t('requests.overdue') : due.days === 1 ? t('requests.overdueDay') : fillTemplate(t('requests.overdueDays'), { n: due.days })
      : due.kind === 'today'
        ? due.time ? fillTemplate(t('requests.dueTodayAt'), { time: due.time }) : t('requests.dueToday')
        : due.days === 1 ? t('requests.dueTomorrow') : fillTemplate(t('requests.dueIn'), { n: due.days });
  return (
    <Badge
      className={cn(
        due.kind === 'overdue'
          ? 'bg-red-600 !font-bold text-white dark:bg-red-500 dark:text-white'
          : due.kind === 'today'
            ? 'bg-gold-100 !font-bold text-gold-800 dark:bg-gold-950/60 dark:text-gold-300'
            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
      )}
    >
      {due.kind !== 'in' && <AlarmClock aria-hidden="true" className="h-3.5 w-3.5" />}
      {label}
    </Badge>
  );
}
