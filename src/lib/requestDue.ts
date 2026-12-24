/**
 * How urgent a department request is, read from its deadline.
 *
 * Days are the school's (Bangkok). A deadline without a time lasts until the
 * end of its day. No React or Supabase here, so it can be tested on its own.
 */
import { bangkokDayTime } from './calendarDays.ts';
import { daysBetween } from './eventDays.ts';
import { requestDeadline } from './requestSchedule.ts';

export interface DueRequest {
  status: string;
  due_at?: string | null;
  due_date: string | null;
}

export type DueState =
  /** 0 days: the hour has passed, but it is still that day */
  | { kind: 'overdue'; days: number }
  | { kind: 'today'; time: string | null }
  /** 1 is tomorrow */
  | { kind: 'in'; days: number };

const isClosedRequest = (request: { status: string }) => request.status === 'completed' || request.status === 'cancelled';

/** Nothing for work that is over, or that has no deadline */
export function dueState(request: DueRequest, now: number): DueState | null {
  const deadline = requestDeadline(request);
  if (isClosedRequest(request) || !Number.isFinite(deadline)) return null;
  const today = bangkokDayTime(new Date(now).toISOString())!.day;
  const due = request.due_at ? bangkokDayTime(request.due_at)! : { day: request.due_date!, time: null };
  if (deadline < now) return { kind: 'overdue', days: daysBetween(due.day, today) };
  const days = daysBetween(today, due.day);
  return days === 0 ? { kind: 'today', time: due.time } : { kind: 'in', days };
}

export type RequestGroupKey = 'late' | 'open' | 'closed';

/** Late work first, then what is open with the nearest deadline on top, then what is over. Empty groups are left out. */
export function groupRequests<T extends DueRequest>(requests: T[], now: number): Array<{ key: RequestGroupKey; requests: T[] }> {
  const groups: Record<RequestGroupKey, T[]> = { late: [], open: [], closed: [] };
  for (const request of requests) {
    groups[isClosedRequest(request) ? 'closed' : dueState(request, now)?.kind === 'overdue' ? 'late' : 'open'].push(request);
  }
  // Requests without a deadline come after the others, in the order they were given
  const nearest = (a: T, b: T) => {
    const [x, y] = [requestDeadline(a), requestDeadline(b)];
    return x === y ? 0 : x < y ? -1 : 1;
  };
  groups.late.sort(nearest);
  groups.open.sort(nearest);
  return (['late', 'open', 'closed'] as const).filter((key) => groups[key].length > 0).map((key) => ({ key, requests: groups[key] }));
}
