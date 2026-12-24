import { useLanguage } from '../../i18n';
import type { ArchivableEvent } from '../../lib/archive';
import { eventDistance } from '../../lib/eventGroups';
import { cn, fillTemplate } from '../../lib/utils';
import { Badge } from '../ui/Badge';

/** "Today", "Day 1 of 2", "In 4 days": how far away an event is, gold when it is on */
export function DistanceChip({ event, today }: { event: ArchivableEvent; today: string }) {
  const { t } = useLanguage();
  const distance = eventDistance(event, today);
  const on = distance.kind === 'today' || distance.kind === 'prep-today';
  const label =
    distance.kind === 'today'
      ? distance.of > 1
        ? fillTemplate(t('calendar.dayOf'), { n: distance.day, total: distance.of })
        : t('dayAlerts.today')
      : distance.kind === 'prep-today'
        ? t(distance.when === 'before' ? 'events.setupToday' : 'events.packUpToday')
        : distance.kind === 'in'
          ? distance.days === 1 ? t('events.tomorrow') : fillTemplate(t('events.inDays'), { n: distance.days })
          : distance.days === 1 ? t('events.yesterday') : fillTemplate(t('events.daysAgo'), { n: distance.days });
  return (
    <Badge
      className={cn(
        on
          ? 'bg-gold-100 !font-bold text-gold-800 dark:bg-gold-950/60 dark:text-gold-300'
          : distance.kind === 'in'
            ? 'bg-navy-50 text-navy-700 dark:bg-navy-900 dark:text-navy-100'
            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
      )}
    >
      {label}
    </Badge>
  );
}
