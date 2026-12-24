/**
 * Today as one picture for the Dashboard: what is on now, what comes next, and
 * where every session sits on a ribbon of hours.
 *
 * Days and hours are the school's (Bangkok), whatever the device is set to. No
 * React or Supabase here, so the arithmetic can be tested on its own.
 */

import { bangkokDayTime, type CalendarEntry } from './calendarDays.ts';

const HOUR = 3_600_000;
/** A session without an end counts as two hours, as on the display board */
const UNKNOWN_LENGTH = 2 * HOUR;
/** Fewer hours than this would make a short day look stretched */
const LEAST_HOURS = 10;

export interface StageTask {
  event_id: string;
  session_id: string | null;
  department_id: string;
  status: string;
}

export interface StageItem {
  key: string;
  eventId: string;
  eventName: string;
  color: string;
  /** The session's name, or '' when it has none */
  title: string;
  /** Setup before, or pack-up after, the days the event itself runs */
  prep: 'before' | 'after' | null;
  location: string;
  /** Milliseconds; null when no time is set */
  start: number | null;
  end: number | null;
  /** HH:mm at school, '' when not set */
  startLabel: string;
  endLabel: string;
  done: number;
  total: number;
  state: 'past' | 'live' | 'later' | 'untimed';
  /** Row on the ribbon, and place and width on it from 0 to 1 */
  lane: number;
  left: number;
  width: number;
}

export interface TodaySchedule {
  /** In the order of the day; the ones without a time last */
  items: StageItem[];
  live: StageItem[];
  next: StageItem | null;
  /** The ribbon: how many rows, and its first and last whole hour */
  lanes: number;
  from: number;
  to: number;
  /** Where "now" is on the ribbon, from 0 to 1; null when it is outside */
  nowAt: number | null;
  jobs: { done: number; total: number; open: Record<string, number> };
}

const isDone = (task: StageTask) => task.status === 'completed';

export function todaySchedule({ entries, tasks, now }: { entries: CalendarEntry[]; tasks: StageTask[]; now: number }): TodaySchedule {
  const counted = tasks.filter((task) => task.status !== 'cancelled');
  const items: StageItem[] = [];
  const jobs: TodaySchedule['jobs'] = { done: 0, total: 0, open: {} };
  const countJobs = (list: StageTask[]) => {
    for (const task of list) {
      jobs.total += 1;
      if (isDone(task)) jobs.done += 1;
      else jobs.open[task.department_id] = (jobs.open[task.department_id] ?? 0) + 1;
    }
  };

  for (const entry of entries) {
    const { event, day } = entry;
    const add = (key: string, title: string, location: string, startAt: string | null | undefined, endAt: string | null | undefined, list: StageTask[]) => {
      const start = startAt ? Date.parse(startAt) : NaN;
      const timed = Number.isFinite(start);
      const givenEnd = endAt ? Date.parse(endAt) : NaN;
      const end = Number.isFinite(givenEnd) && givenEnd > start ? givenEnd : start + UNKNOWN_LENGTH;
      items.push({
        key,
        eventId: event.id,
        eventName: event.name,
        color: event.header_color || '',
        title: title.trim(),
        prep: entry.kind === 'prep' ? entry.when : null,
        location,
        start: timed ? start : null,
        end: timed ? end : null,
        startLabel: timed ? bangkokDayTime(startAt)?.time ?? '' : '',
        endLabel: timed && end === givenEnd ? bangkokDayTime(endAt)?.time ?? '' : '',
        done: list.filter(isDone).length,
        total: list.length,
        state: !timed ? 'untimed' : now >= end ? 'past' : now >= start ? 'live' : 'later',
        lane: 0,
        left: 0,
        width: 0
      });
    };

    // Work that belongs to no session counts on the event's first day, as on the board
    const general = counted.filter((task) => task.event_id === event.id && !task.session_id && event.event_date === day);
    countJobs(general);
    for (const session of entry.sessions) {
      const sessionTasks = counted.filter((task) => task.session_id === session.id);
      countJobs(sessionTasks);
      add(session.id, session.title ?? '', session.location || event.location || '', session.start_time, session.end_time, sessionTasks);
    }
    if (entry.sessions.length === 0) {
      const onDay = (value: string | null | undefined) => (bangkokDayTime(value)?.day === day ? value : null);
      add(entry.key, '', event.location || '', entry.kind === 'prep' ? onDay(event.setup_start) : onDay(event.event_start), entry.kind === 'prep' ? null : onDay(event.event_finish), general);
    }
  }

  items.sort((a, b) => (a.start ?? Infinity) === (b.start ?? Infinity) ? a.eventName.localeCompare(b.eventName) : (a.start ?? Infinity) - (b.start ?? Infinity));
  const timed = items.filter((item): item is StageItem & { start: number; end: number } => item.start !== null && item.end !== null);
  const schedule: TodaySchedule = {
    items,
    live: items.filter((item) => item.state === 'live'),
    next: items.find((item) => item.state === 'later') ?? null,
    lanes: 0,
    from: 0,
    to: 0,
    nowAt: null,
    jobs
  };
  if (timed.length === 0) return schedule;

  const midnight = Date.parse(`${entries[0].day}T00:00:00+07:00`);
  const hourOf = (at: number) => Math.min(24, Math.max(0, (at - midnight) / HOUR));
  const nowHour = (now - midnight) / HOUR;
  let from = Math.max(0, Math.floor(hourOf(Math.min(...timed.map((item) => item.start)))) - 1);
  let to = Math.min(24, Math.ceil(hourOf(Math.max(...timed.map((item) => item.end)))) + 1);
  // "Now" is worth a little more room, not half an empty day
  if (nowHour >= 0 && nowHour < from && from - nowHour <= 2) from = Math.floor(nowHour);
  if (nowHour <= 24 && nowHour > to && nowHour - to <= 2) to = Math.ceil(nowHour);
  while (to - from < LEAST_HOURS) {
    if (to < 24) to += 1;
    if (to - from < LEAST_HOURS && from > 0) from -= 1;
  }

  const laneEnds: number[] = [];
  for (const item of timed) {
    const free = laneEnds.findIndex((end) => end <= item.start);
    item.lane = free === -1 ? laneEnds.length : free;
    laneEnds[item.lane] = item.end;
    item.left = (hourOf(item.start) - from) / (to - from);
    item.width = (hourOf(item.end) - hourOf(item.start)) / (to - from);
  }
  schedule.lanes = laneEnds.length;
  schedule.from = from;
  schedule.to = to;
  schedule.nowAt = nowHour >= from && nowHour <= to ? (nowHour - from) / (to - from) : null;
  return schedule;
}
