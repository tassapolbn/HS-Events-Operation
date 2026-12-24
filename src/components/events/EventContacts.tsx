import { Mail, Phone, UserRound } from 'lucide-react';
import { useLanguage } from '../../i18n';
import { cn } from '../../lib/utils';
import type { EventContact } from '../../types';

/**
 * Who to ask about this event, shown where the event is identified.
 *
 * A phone number on a board is only useful if it can be dialled from the phone
 * in someone's hand, so the number and the address are links rather than text.
 * On the dark event bar the chips carry their own light background, because a
 * name has to stay readable whatever colour the event was given.
 */
export function EventContacts({
  contacts,
  tone = 'plain',
  compact = false,
  className
}: {
  contacts: EventContact[] | undefined;
  /** 'onDark' sits on a coloured event bar, 'plain' on a white card */
  tone?: 'onDark' | 'plain';
  compact?: boolean;
  className?: string;
}) {
  const { t, lang } = useLanguage();
  const people = (contacts ?? []).filter((item) => item.name?.trim());
  if (people.length === 0) return null;

  const chip =
    tone === 'onDark'
      ? 'bg-white/15 text-white ring-1 ring-inset ring-white/25'
      : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200';
  const quiet = tone === 'onDark' ? 'text-white/70' : 'text-slate-500 dark:text-slate-400';
  const link =
    tone === 'onDark'
      ? 'underline decoration-white/40 underline-offset-2 hover:decoration-white'
      : 'underline decoration-slate-400 underline-offset-2 hover:text-navy-700 dark:hover:text-gold-300';

  if (compact) {
    const compactLink = 'inline-flex h-9 w-9 shrink-0 items-center justify-center gap-1 rounded-full bg-white text-navy-800 ring-1 ring-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700 md:h-auto md:w-auto md:min-w-0 md:shrink md:bg-transparent md:ring-0 md:underline md:decoration-slate-400 md:underline-offset-2 md:dark:bg-transparent hover:text-navy-700 dark:hover:text-gold-300';
    return (
      <div className={cn('flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1', className)} data-event-contacts={people.length}>
        {people.map((person, index) => (
          <span key={`${person.name}-${index}`} className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm font-bold text-slate-700 dark:text-slate-200">
            {index === 0 && <span className="mr-1.5 text-[0.7rem] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-400">{t('events.contactsOnBoard')}</span>}
            <UserRound className="h-3.5 w-3.5 shrink-0 text-slate-600 dark:text-slate-400" />
            <span className="min-w-0 [overflow-wrap:anywhere]">{person.name}</span>
            {person.role && <span className="min-w-0 text-xs font-semibold text-slate-600 [overflow-wrap:anywhere] dark:text-slate-400">{person.role}</span>}
            {(person.phone || person.email) && (
              <span className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5">
                {person.phone && (
                  <a href={`tel:${person.phone.replace(/\s+/g, '')}`} className={cn(compactLink, 'text-xs font-semibold tabular-nums')}
                    aria-label={`${lang === 'th' ? 'โทรหา' : 'Call'} ${person.name}: ${person.phone}`} title={person.phone}>
                    <Phone className="h-4 w-4 shrink-0 md:h-3 md:w-3" /><span className="hidden min-w-0 break-all md:inline">{person.phone}</span>
                  </a>
                )}
                {person.email && (
                  <a href={`mailto:${person.email}`} className={cn(compactLink, 'text-xs font-semibold')}
                    aria-label={`${lang === 'th' ? 'อีเมลถึง' : 'Email'} ${person.name}: ${person.email}`} title={person.email}>
                    <Mail className="h-4 w-4 shrink-0 md:h-3 md:w-3" /><span className="hidden min-w-0 [overflow-wrap:anywhere] md:inline">{person.email}</span>
                  </a>
                )}
              </span>
            )}
          </span>
        ))}
      </div>
    );
  }

  // A round button on a phone, the number or the address itself on a wider screen
  const way = 'inline-flex h-10 w-10 shrink-0 items-center justify-center gap-1 rounded-full text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current max-md:bg-white/15 md:h-auto md:w-auto md:min-w-0 md:max-w-full md:shrink md:rounded';

  return (
    <div className={cn('flex min-w-0 max-w-full flex-wrap items-center gap-2', className)} data-event-contacts={people.length}>
      <span className={cn('text-[0.7rem] font-extrabold uppercase tracking-wider', quiet)}>
        {t('events.contactsOnBoard')}
      </span>
      {people.map((person, index) => (
        <span
          key={`${person.name}-${index}`}
          className={cn('inline-flex w-full min-w-0 max-w-full items-center gap-x-2 gap-y-0.5 rounded-xl py-1 pl-2.5 pr-1 text-sm font-bold md:w-auto md:flex-wrap md:pr-2.5', chip)}
        >
          <span className="flex min-w-0 max-w-full items-center gap-2 [overflow-wrap:anywhere] max-md:flex-1">
            <UserRound aria-hidden="true" className={cn('h-3.5 w-3.5 shrink-0', quiet)} />
            <span className="min-w-0 [overflow-wrap:anywhere] max-md:flex-1 md:contents">
              <span className="min-w-0 [overflow-wrap:anywhere]">{person.name}</span>
              {person.role && <span className={cn('min-w-0 text-xs font-semibold max-md:block', quiet)}>{person.role}</span>}
            </span>
          </span>
          {person.phone && (
            <a href={`tel:${person.phone.replace(/\s+/g, '')}`} aria-label={`${lang === 'th' ? 'โทรหา' : 'Call'} ${person.name}: ${person.phone}`} title={person.phone} className={cn(way, 'tabular-nums', link)}>
              <Phone aria-hidden="true" className="h-4 w-4 shrink-0 md:h-3 md:w-3" /> <span className="hidden min-w-0 break-all md:inline">{person.phone}</span>
            </a>
          )}
          {person.email && (
            <a href={`mailto:${person.email}`} aria-label={`${lang === 'th' ? 'อีเมลถึง' : 'Email'} ${person.name}: ${person.email}`} title={person.email} className={cn(way, link)}>
              <Mail aria-hidden="true" className="h-4 w-4 shrink-0 md:h-3 md:w-3" /> <span className="hidden min-w-0 [overflow-wrap:anywhere] md:inline">{person.email}</span>
            </a>
          )}
        </span>
      ))}
    </div>
  );
}
