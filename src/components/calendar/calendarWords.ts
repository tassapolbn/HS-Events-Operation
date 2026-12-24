import type { TKey } from '../../i18n';
import { prepLabel, type CalendarEntry, type CalendarSession, type PrepWords } from '../../lib/calendarDays';
import { formatTime, type Lang } from '../../lib/utils';

type Translate = (key: TKey) => string;

/** The words a setup or pack-up day falls back on when its session has no name */
export function prepWords(t: Translate): PrepWords {
  return {
    setupBegins: t('events.setupStart'),
    before: t('calendar.prepDay'),
    after: t('calendar.afterDay'),
    session: t('calendar.session')
  };
}

/** "13:00–16:00", "13:00", or nothing when no time is set */
export function sessionWhen(session: CalendarSession, lang: Lang): string {
  if (!session.start_time) return '';
  return session.end_time ? `${formatTime(session.start_time, lang)}–${formatTime(session.end_time, lang)}` : formatTime(session.start_time, lang);
}

/** What an entry says when it is pointed at: the whole name, then its sessions */
export function entryTitle(entry: CalendarEntry, t: Translate, lang: Lang): string {
  const lines = [entry.kind === 'prep' ? `${prepLabel(entry, prepWords(t))} · ${entry.event.name}` : entry.event.name];
  for (const session of entry.sessions) {
    lines.push([sessionWhen(session, lang), session.title || t('calendar.session')].filter(Boolean).join(' '));
  }
  return lines.join('\n');
}
