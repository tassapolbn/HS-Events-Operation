import { Check, Wrench } from 'lucide-react';
import { useLanguage } from '../../i18n';
import { prepLabel, type CalendarEntry } from '../../lib/calendarDays';
import { cn } from '../../lib/utils';
import { prepWords, sessionWhen } from './calendarWords';

/** Diagonal lines over an entry that is not confirmed yet */
export const DRAFT_LINES = 'bg-[repeating-linear-gradient(135deg,transparent_0_5px,color-mix(in_srgb,currentColor_13%,transparent)_5px_7px)]';

/** A setup or pack-up day: only an outline, in the colour of the event it belongs to */
export const PREP_OUTLINE =
  'border border-dashed border-[color:var(--tone-bar)] text-[color:var(--tone-ink)] hover:bg-[color:var(--tone-soft)] ' +
  'dark:border-[color:var(--tone-bar-dark)] dark:text-[color:var(--tone-ink-dark)] dark:hover:bg-[color:var(--tone-soft-dark)]';

/** In front of the name: a spanner for setup and pack-up, a tick for what is over */
export function EntryMark({ entry, className = 'h-3 w-3' }: { entry: CalendarEntry; className?: string }) {
  if (entry.kind === 'prep') return <Wrench aria-hidden="true" className={cn('shrink-0', className)} />;
  if (entry.event.status === 'completed') return <Check aria-hidden="true" strokeWidth={3} className={cn('shrink-0', className)} />;
  return null;
}

/** The sessions of an entry's day, with their times */
export function SessionLines({ entry, compact }: { entry: CalendarEntry; compact?: boolean }) {
  const { t, lang } = useLanguage();
  // A setup day is named after its session, so one alone only adds its time
  const alone = entry.kind === 'prep' && entry.sessions.length <= 1;
  if (alone) {
    const when = entry.setupTime ?? (entry.sessions[0] ? sessionWhen(entry.sessions[0], lang) : '');
    return when ? <span className={cn('block tabular-nums', compact ? 'text-[11px]' : 'mt-1 text-xs')}>{when}</span> : null;
  }
  if (entry.sessions.length === 0) return null;
  return (
    <span className={cn('block', compact ? 'mt-1 space-y-0.5' : 'mt-2 space-y-1')}>
      {entry.sessions.map((session) => {
        const when = sessionWhen(session, lang);
        return (
          <span
            key={session.id}
            data-calendar-session={session.id}
            className={cn('flex', compact ? 'flex-wrap gap-x-1.5 text-[11px] leading-snug' : 'gap-2 text-xs text-slate-600 dark:text-slate-300')}
          >
            {when && <span className={cn('shrink-0 font-semibold tabular-nums', !compact && 'min-w-[5.25rem]')}>{when}</span>}
            <span className={compact ? 'min-w-0 break-words' : 'truncate'}>{session.title || t('calendar.session')}</span>
          </span>
        );
      })}
    </span>
  );
}

export function PrepLabel({ entry, className }: { entry: CalendarEntry; className?: string }) {
  const { t } = useLanguage();
  if (entry.kind !== 'prep') return null;
  return (
    <span className={cn('flex items-center gap-1.5 font-bold', className)}>
      <Wrench aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
      <span className="min-w-0 truncate">{prepLabel(entry, prepWords(t))}</span>
    </span>
  );
}
