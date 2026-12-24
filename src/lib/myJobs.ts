/**
 * One department's jobs, by event: what is still ahead first, soonest on top,
 * and events that are over at the end, the latest first. No React or Supabase
 * here, so it can be tested on its own.
 */
import { eventEndDate, type EventSpan } from './eventDays.ts';

export interface DepartmentJob {
  id: string;
  event_id: string;
  status: string;
  sort_order: number;
  start_time: string | null;
  events: EventSpan & { id: string; name: string };
}

export interface JobGroup<T extends DepartmentJob> {
  event: T['events'];
  /** The event is over */
  past: boolean;
  /** Still to do, in the order of the day */
  open: T[];
  /** Done or cancelled */
  closed: T[];
  done: number;
  /** Without the cancelled ones */
  total: number;
}

const isClosed = (job: DepartmentJob) => job.status === 'completed' || job.status === 'cancelled';

export function groupJobs<T extends DepartmentJob>(jobs: T[], today: string): Array<JobGroup<T>> {
  const groups = new Map<string, JobGroup<T>>();
  for (const job of jobs) {
    let group = groups.get(job.event_id);
    if (!group) {
      group = { event: job.events, past: eventEndDate(job.events) < today, open: [], closed: [], done: 0, total: 0 };
      groups.set(job.event_id, group);
    }
    (isClosed(job) ? group.closed : group.open).push(job);
    if (job.status !== 'cancelled') group.total += 1;
    if (job.status === 'completed') group.done += 1;
  }
  const inOrder = (a: T, b: T) => (a.start_time ?? '9999').localeCompare(b.start_time ?? '9999') || a.sort_order - b.sort_order;
  for (const group of groups.values()) {
    group.open.sort(inOrder);
    group.closed.sort(inOrder);
  }
  return [...groups.values()].sort((a, b) => {
    if (a.past !== b.past) return a.past ? 1 : -1;
    const byDay = a.event.event_date.localeCompare(b.event.event_date) || a.event.name.localeCompare(b.event.name);
    return a.past ? -byDay : byDay;
  });
}
