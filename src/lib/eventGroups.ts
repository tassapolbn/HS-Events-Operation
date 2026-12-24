/**
 * The events list, in the order the team works: what is on now, what comes
 * next week, what is further away, and what is over.
 *
 * Days are school days (yyyy-MM-dd). No React or Supabase here, so the rules
 * can be tested on their own.
 */

import { eventLastDay, type ArchivableEvent } from './archive.ts';
import { daysBetween, eventCoversDay, eventDayCount, eventDayIndex, shiftDay } from './eventDays.ts';

export type EventGroupKey = 'now' | 'week' | 'later' | 'past';

export interface EventGroup<T> {
  key: EventGroupKey;
  events: T[];
}

const sessionDays = (event: ArchivableEvent): string[] => (event.event_sessions ?? []).map((session) => session.session_date);

/**
 * Which part of the list an event belongs to. A setup or pack-up day counts as
 * the event being on, and so does a gap between its first day and its last
 * session: it has begun and is not over.
 */
export function eventGroupKey(event: ArchivableEvent, today: string): EventGroupKey {
  if (eventLastDay(event) < today) return 'past';
  if (event.event_date <= today || sessionDays(event).includes(today)) return 'now';
  return event.event_date <= shiftDay(today, 7) ? 'week' : 'later';
}

/** The groups that have something in them. Soonest first; past events newest first. */
export function groupEvents<T extends ArchivableEvent & { name: string }>(events: T[], today: string): EventGroup<T>[] {
  const groups: Record<EventGroupKey, T[]> = { now: [], week: [], later: [], past: [] };
  for (const event of events) groups[eventGroupKey(event, today)].push(event);
  const byName = (a: T, b: T) => a.name.localeCompare(b.name);
  for (const key of ['now', 'week', 'later'] as const) groups[key].sort((a, b) => a.event_date.localeCompare(b.event_date) || byName(a, b));
  groups.past.sort((a, b) => eventLastDay(b).localeCompare(eventLastDay(a)) || byName(a, b));
  return (['now', 'week', 'later', 'past'] as const).filter((key) => groups[key].length > 0).map((key) => ({ key, events: groups[key] }));
}

/** How far away an event is, for the chip beside its name */
export type EventDistance =
  | { kind: 'today'; day: number; of: number }
  /** Only its setup or pack-up is today */
  | { kind: 'prep-today'; when: 'before' | 'after' }
  | { kind: 'in'; days: number }
  | { kind: 'ago'; days: number };

export function eventDistance(event: ArchivableEvent, today: string): EventDistance {
  if (eventCoversDay(event, today)) return { kind: 'today', day: eventDayIndex(event, today), of: eventDayCount(event) };
  const days = sessionDays(event);
  if (days.includes(today)) return { kind: 'prep-today', when: today < event.event_date ? 'before' : 'after' };
  if (event.event_date > today) return { kind: 'in', days: daysBetween(today, event.event_date) };
  // Over, but for a later session: the wait is for that session
  const next = days.filter((day) => day > today).sort()[0];
  return next ? { kind: 'in', days: daysBetween(today, next) } : { kind: 'ago', days: daysBetween(eventLastDay(event), today) };
}
