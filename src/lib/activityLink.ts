import type { AuditEntry } from '../types';

export type ActivityVerb = 'INSERT' | 'UPDATE' | 'DELETE' | 'finished';

/** What happened: a job ticked off is "finished", and moving something to the bin is "deleted" */
export function activityVerb(entry: Pick<AuditEntry, 'action' | 'old_data' | 'new_data'>): ActivityVerb {
  if (entry.action !== 'UPDATE') return entry.action;
  if (entry.new_data?.deleted_at && !entry.old_data?.deleted_at) return 'DELETE';
  if (entry.new_data?.status === 'completed' && entry.old_data?.status !== 'completed') return 'finished';
  return 'UPDATE';
}

/**
 * Where a line of the history leads: the event, the request, or the job inside
 * its event. Null for something that is gone, or that has no page of its own.
 */
export function activityLink(entry: Pick<AuditEntry, 'table_name' | 'record_id' | 'action' | 'new_data'>): string | null {
  const row = entry.new_data;
  if (entry.action === 'DELETE' || !row || row.deleted_at) return null;
  const eventId = typeof row.event_id === 'string' ? row.event_id : '';
  switch (entry.table_name) {
    case 'events':
      return `/events/${entry.record_id}`;
    case 'department_requests':
      return `/requests/${entry.record_id}`;
    case 'event_tasks':
      return eventId ? `/events/${eventId}?task=${entry.record_id}` : null;
    case 'event_sessions':
      return eventId ? `/events/${eventId}` : null;
    default:
      return null;
  }
}
