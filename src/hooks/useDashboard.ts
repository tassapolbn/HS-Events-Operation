import { useQuery } from '@tanstack/react-query';
import { addDays, format } from 'date-fns';
import { supabase } from '../lib/supabase';
import { isArchiveSchemaMissing } from '../lib/archive';
import { eventCoversDay } from '../lib/eventDays';
import type { Campus, EventWithTasks, TaskStatus } from '../types';

export interface DashboardData {
  todayEvents: EventWithTasks[];
  upcomingEvents: EventWithTasks[];
  /** The two above and the events of the past week, whose packing up may still be on today's programme */
  nearbyEvents: EventWithTasks[];
  monthEvents: { id: string; event_date: string; status: string }[];
  pendingTasks: number;
  completedTasks: number;
  /** Jobs and requests per department; cancelled ones are left out */
  workload: Record<string, { open: number; done: number }>;
}

// The same rule as the request badges: a new or returned request is waiting for someone too
const isOpen = (status: TaskStatus) => status !== 'completed' && status !== 'cancelled';

export function useDashboard(campus?: Campus) {
  return useQuery({
    queryKey: ['dashboard', campus ?? 'ALL'],
    refetchInterval: 120_000,
    queryFn: async (): Promise<DashboardData> => {
      const today = format(new Date(), 'yyyy-MM-dd');
      const horizon = format(addDays(new Date(), 14), 'yyyy-MM-dd');
      const weekAgo = format(addDays(new Date(), -7), 'yyyy-MM-dd');
      const monthStart = format(new Date(), 'yyyy-MM-01');
      const monthEnd = format(addDays(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0), 0), 'yyyy-MM-dd');

      // Campus scoping: events and department_requests carry campus directly.
      // event_tasks has no campus column, so we scope it through its parent
      // event via an inner join. The same join leaves out tasks of archived or
      // deleted events, and archived requests drop out too, so filed-away work
      // never counts as pending.
      let eventsQ = supabase
        .from('events')
        .select('*, event_tasks(id, event_id, session_id, department_id, status, assigned_staff, title, deleted_at)')
        .is('deleted_at', null)
        .neq('status', 'archived')
        // Running today or starting within two weeks, and what has just finished
        .or(`end_date.gte.${weekAgo},event_date.gte.${weekAgo}`)
        .lte('event_date', horizon)
        .order('event_date');
      let tasksQ = supabase
        .from('event_tasks')
        .select('department_id, status, events!inner(campus, status, deleted_at)')
        .is('deleted_at', null)
        .is('events.deleted_at', null)
        .neq('events.status', 'archived');
      const requestsQuery = (hideArchived: boolean) => {
        let query = supabase.from('department_requests').select('department_id, status').is('deleted_at', null);
        if (hideArchived) query = query.is('archived_at', null);
        return campus ? query.eq('campus', campus) : query;
      };
      let monthQ = supabase
        .from('events')
        .select('id, event_date, status')
        .is('deleted_at', null)
        .gte('event_date', monthStart)
        .lte('event_date', monthEnd);

      if (campus) {
        eventsQ = eventsQ.eq('campus', campus);
        tasksQ = tasksQ.eq('events.campus', campus);
        monthQ = monthQ.eq('campus', campus);
      }

      const [eventsRes, tasksRes, firstRequestsRes, monthRes] = await Promise.all([eventsQ, tasksQ, requestsQuery(true), monthQ]);
      // Until the archive migration runs there is no archived_at, and nothing is archived
      const requestsRes = isArchiveSchemaMissing(firstRequestsRes.error) ? await requestsQuery(false) : firstRequestsRes;

      if (eventsRes.error) throw eventsRes.error;

      const events = ((eventsRes.data ?? []) as EventWithTasks[]).map((event) => ({
        ...event,
        event_tasks: (event.event_tasks ?? []).filter((task) => !task.deleted_at)
      }));

      // Cast via unknown: the conditional embed select ('events!inner(campus)')
      // widens the parsed row type, so we normalise to the fields we use.
      const tasks = (tasksRes.data ?? []) as unknown as { department_id: string; status: TaskStatus }[];
      const requests = (requestsRes.data ?? []) as { department_id: string; status: TaskStatus }[];
      const combined = [...tasks, ...requests];

      const workload: DashboardData['workload'] = {};
      for (const item of combined) {
        if (item.status === 'cancelled') continue;
        const load = (workload[item.department_id] ??= { open: 0, done: 0 });
        if (isOpen(item.status)) load.open += 1;
        else load.done += 1;
      }

      return {
        todayEvents: events.filter((event) => eventCoversDay(event, today)),
        upcomingEvents: events.filter((event) => event.event_date > today),
        nearbyEvents: events,
        monthEvents: (monthRes.data ?? []) as { id: string; event_date: string; status: string }[],
        pendingTasks: combined.filter((item) => isOpen(item.status)).length,
        completedTasks: combined.filter((item) => item.status === 'completed').length,
        workload
      };
    }
  });
}
