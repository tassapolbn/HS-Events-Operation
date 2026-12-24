import { useMemo, useState } from 'react';
import { ClipboardList, Plus, SlidersHorizontal } from 'lucide-react';
import { useEvents, type EventFilters } from '../hooks/useEvents';
import { useArchiveMutations } from '../hooks/useArchive';
import { useDepartments } from '../hooks/useDepartments';
import { useDebounce } from '../hooks/useDebounce';
import { useLanguage, type TKey } from '../i18n';
import { useAuth } from '../contexts/AuthContext';
import { useCampus } from '../contexts/CampusContext';
import { useToast } from '../components/ui/Toast';
import { Button, LinkButton } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Select, Input } from '../components/ui/Input';
import { EmptyState } from '../components/ui/EmptyState';
import { ListHeading } from '../components/ui/ListHeading';
import { LoadProblem } from '../components/ui/LoadProblem';
import { SearchField } from '../components/ui/SearchField';
import { ListSkeleton } from '../components/ui/Skeleton';
import { EventCard } from '../components/events/EventCard';
import { ArchiveItemButton, ArchiveSweep, useArchiveFeedback } from '../components/archive/ArchiveControls';
import { ACTIVE_EVENT_STATUSES } from '../lib/constants';
import { eventArchiveReason, hasArchiveColumns, schoolToday } from '../lib/archive';
import { groupEvents, type EventGroupKey } from '../lib/eventGroups';
import type { EventStatus } from '../types';

const GROUP_LABEL: Record<EventGroupKey, TKey> = {
  now: 'events.groupNow',
  week: 'events.groupWeek',
  later: 'events.groupLater',
  past: 'events.groupPast'
};

export function EventsPage() {
  const { t, deptName } = useLanguage();
  const { isEventsTeam } = useAuth();
  const { campusFilter } = useCampus();
  const { data: departments } = useDepartments();

  const [search, setSearch] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [status, setStatus] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [staff, setStaff] = useState('');

  const debouncedSearch = useDebounce(search);
  const debouncedStaff = useDebounce(staff);

  const filters = useMemo<EventFilters>(
    () => ({
      search: debouncedSearch || undefined,
      status: status || undefined,
      departmentId: departmentId || undefined,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      staff: debouncedStaff || undefined,
      campus: campusFilter
    }),
    [debouncedSearch, status, departmentId, dateFrom, dateTo, debouncedStaff, campusFilter]
  );

  const { data: events, isLoading, refetch } = useEvents(filters);
  const filterCount = [status, departmentId, dateFrom, dateTo, staff].filter(Boolean).length;
  const hasFilters = filterCount > 0;

  const { toast } = useToast();
  const report = useArchiveFeedback();
  const { archiveEvents, restoreEvents } = useArchiveMutations();

  // Past or completed events in the list as currently filtered can move to the Archive
  const today = schoolToday();
  // No Archive buttons until the database has the archive columns (migration run)
  const archivable = useMemo(
    () => (hasArchiveColumns(events) ? events ?? [] : []).flatMap((event) => {
      const reason = eventArchiveReason(event, today);
      return reason ? [{ id: event.id, label: event.name, reason, status: event.status }] : [];
    }),
    [events, today]
  );
  const archivableIds = new Set(archivable.map((item) => item.id));
  // What is on now first, then what comes next: the order the work happens in
  const groups = useMemo(() => groupEvents(events ?? [], today), [events, today]);

  /** Archive, with Undo putting each event back to the status it had */
  const archive = async (rows: Array<{ id: string; status: EventStatus }>) => {
    const ids = rows.map((row) => row.id);
    try {
      const changed = await archiveEvents.mutateAsync(ids);
      report(changed, ids.length, 'archive.archivedCount', async () => {
        try {
          const restored = await restoreEvents.mutateAsync(rows.map((row) => ({ id: row.id, status_before_archive: row.status })));
          report(restored, ids.length, 'archive.restoredCount');
        } catch {
          toast(t('common.errorGeneric'), 'error');
        }
      });
    } catch {
      toast(t('common.errorGeneric'), 'error');
    }
  };

  const clearFilters = () => {
    setStatus(''); setDepartmentId(''); setDateFrom(''); setDateTo(''); setStaff('');
  };

  return (
    <div className="animate-page-in space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight text-navy-800 dark:text-white lg:text-3xl">{t('events.title')}</h1>
        {isEventsTeam && (
          <div className="flex flex-wrap items-center gap-2">
            <ArchiveSweep kind="events" items={archivable} onArchive={() => archive(archivable)} busy={archiveEvents.isPending} />
            <LinkButton to="/events/new" variant="gold"><Plus className="h-4 w-4" /> {t('events.newEvent')}</LinkButton>
          </div>
        )}
      </div>

      {/* Search + filter toggle */}
      <div className="flex flex-wrap gap-2">
        <SearchField label={t('events.searchPlaceholder')} value={search} onChange={setSearch} className="min-w-[220px] flex-1" />
        <Button variant={showFilters || hasFilters ? 'primary' : 'outline'} onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters}>
          <SlidersHorizontal className="h-4 w-4" /> {t('common.filters')}{hasFilters && ` · ${filterCount}`}
        </Button>
      </div>

      {showFilters && (
        <Card className="animate-slide-up p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Select label={t('common.status')} value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">{t('common.all')}</option>
              {ACTIVE_EVENT_STATUSES.map((s) => <option key={s} value={s}>{t(`eventStatus.${s}`)}</option>)}
            </Select>
            <Select label={t('common.department')} value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
              <option value="">{t('common.all')}</option>
              {(departments ?? []).map((d) => <option key={d.id} value={d.id}>{deptName(d)}</option>)}
            </Select>
            <Input label={t('events.dateFrom')} type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
            <Input label={t('events.dateTo')} type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
            <Input label={t('events.assignedStaff')} value={staff} onChange={(e) => setStaff(e.target.value)} />
          </div>
          {hasFilters && (
            <button type="button" onClick={clearFilters} className="relative mt-3 rounded text-xs font-semibold text-navy-700 underline-offset-2 before:absolute before:-inset-x-2 before:-inset-y-3 before:content-[''] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 dark:text-gold-400">
              {t('common.clearFilters')}
            </button>
          )}
        </Card>
      )}

      {isLoading ? (
        <ListSkeleton />
      ) : !events ? (
        <LoadProblem onRetry={refetch} />
      ) : events.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          message={hasFilters || search ? t('common.noResults') : t('events.noEvents')}
          action={
            isEventsTeam && !hasFilters && !search ? (
              <LinkButton to="/events/new" size="sm" variant="gold"><Plus className="h-4 w-4" /> {t('events.newEvent')}</LinkButton>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-6">
          {groups.map((group, groupIndex) => {
            const before = groups.slice(0, groupIndex).reduce((sum, item) => sum + item.events.length, 0);
            return (
              <section key={group.key} data-event-group={group.key} className="space-y-3">
                <ListHeading label={t(GROUP_LABEL[group.key])} count={group.events.length} live={group.key === 'now'} />
                {group.events.map((event, i) => (
                  <EventCard
                    key={event.id}
                    event={event}
                    departments={departments ?? []}
                    today={today}
                    index={before + i}
                    quiet={group.key === 'past'}
                    actions={
                      isEventsTeam && archivableIds.has(event.id) ? (
                        <ArchiveItemButton
                          label={`${t('archive.archive')}: ${event.name}`}
                          disabled={archiveEvents.isPending}
                          onArchive={() => archive([{ id: event.id, status: event.status }])}
                        />
                      ) : undefined
                    }
                  />
                ))}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
