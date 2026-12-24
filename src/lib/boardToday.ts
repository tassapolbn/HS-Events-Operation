import type { DisplayEvent, DisplaySession, DisplayTask } from '../types';
import { daysBetween } from './eventDays.ts';
import { sessionTimeline } from './sessionTimeline.ts';

function openCounts(tasks: DisplayTask[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const task of tasks) {
    if (task.status !== 'completed') counts[task.department_id] = (counts[task.department_id] ?? 0) + 1;
  }
  return counts;
}

/** Count today's work across sessions and the whole-event block, once per job. */
export function openJobsByDepartment(events: DisplayEvent[], today: string): Record<string, number> {
  return openCounts(sessionTimeline(events).filter(entry => entry.date === today).flatMap(entry => entry.block.tasks));
}

export interface TodaySession {
  key: string;
  eventName: string;
  /** The event's own colour, '' when it has none */
  color: string;
  sessionTitle: string;
  location: string;
  startTime: string;
  endTime: string | null;
  openCounts: Record<string, number>;
  /** All of its jobs, open or done */
  jobs: number;
}

export interface NowAndNext {
  /** passed: how much of the session is over, from 0 to 1 */
  now: (TodaySession & { passed: number })[];
  next: (TodaySession & { minutes: number }) | null;
  /** With nothing more to come today: the first work of the next day that has some */
  later: (Omit<TodaySession, 'startTime'> & { startTime: string | null; date: string; days: number }) | null;
}

function brief(event: DisplayEvent, session: DisplaySession | null, tasks: DisplayTask[]) {
  const location = session?.location || event.location;
  return {
    key: `${event.id}:${session?.id ?? 'general'}`,
    eventName: event.name,
    color: event.header_color || '',
    sessionTitle: session?.title || location,
    location,
    startTime: session ? session.start_time : event.event_start,
    endTime: session ? session.end_time : event.event_finish,
    openCounts: openCounts(tasks),
    jobs: tasks.length
  };
}

/** Only timed sessions on the school day participate; overlapping sessions all stay visible. */
export function nowAndNext(events: DisplayEvent[], nowMs: number, today: string): NowAndNext {
  const result: NowAndNext = { now: [], next: null, later: null };
  const timeline = sessionTimeline(events);
  const entries = timeline
    .filter(entry => entry.date === today && entry.block.session?.start_time)
    .sort((a, b) => Date.parse(a.block.session!.start_time!) - Date.parse(b.block.session!.start_time!));
  for (const { event, block } of entries) {
    const session = block.session!;
    const start = Date.parse(session.start_time!);
    if (!Number.isFinite(start)) continue;
    const end = session.end_time ? Date.parse(session.end_time) : start + 2 * 60 * 60 * 1000;
    const entry: TodaySession = { ...brief(event, session, block.tasks), startTime: session.start_time! };
    if (start <= nowMs && nowMs < end) result.now.push({ ...entry, passed: (nowMs - start) / (end - start) });
    else if (start > nowMs && !result.next) {
      result.next = { ...entry, minutes: Math.ceil((start - nowMs) / 60000) };
    }
  }
  if (!result.next) {
    const coming = timeline.find(entry => entry.date > today);
    if (coming) {
      result.later = {
        ...brief(coming.event, coming.block.session, coming.block.tasks),
        date: coming.date,
        days: daysBetween(today, coming.date)
      };
    }
  }
  return result;
}
