import { useMemo, useState } from 'react';
import { Inbox, Plus, SlidersHorizontal } from 'lucide-react';
import { useRequests, type RequestFilters } from '../hooks/useRequests';
import { useArchiveMutations } from '../hooks/useArchive';
import { useDepartments } from '../hooks/useDepartments';
import { useDebounce } from '../hooks/useDebounce';
import { useNow } from '../hooks/useNow';
import { useLanguage, type TKey } from '../i18n';
import { useAuth } from '../contexts/AuthContext';
import { useCampus } from '../contexts/CampusContext';
import { useToast } from '../components/ui/Toast';
import { Button, LinkButton } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input, Select } from '../components/ui/Input';
import { EmptyState } from '../components/ui/EmptyState';
import { ListHeading } from '../components/ui/ListHeading';
import { LoadProblem } from '../components/ui/LoadProblem';
import { SearchField } from '../components/ui/SearchField';
import { ListSkeleton } from '../components/ui/Skeleton';
import { ArchiveItemButton, ArchiveSweep, useArchiveFeedback } from '../components/archive/ArchiveControls';
import { RequestCard } from '../components/requests/RequestCard';
import { PRIORITIES, REQUEST_STATUSES } from '../lib/constants';
import { hasArchiveColumns, requestArchiveReason, schoolToday } from '../lib/archive';
import { groupRequests, type RequestGroupKey } from '../lib/requestDue';

const GROUP_LABEL: Record<RequestGroupKey, TKey> = {
  late: 'requests.groupLate',
  open: 'requests.groupOpen',
  closed: 'requests.groupClosed'
};

export function RequestsPage() {
  const { t, deptName } = useLanguage();
  const { isEventsTeam } = useAuth();
  const { campusFilter } = useCampus();
  const { data: departments } = useDepartments();
  const now = useNow(60_000);

  const [search, setSearch] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [departmentId, setDepartmentId] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const debouncedSearch = useDebounce(search);
  const filters = useMemo<RequestFilters>(
    () => ({
      search: debouncedSearch || undefined,
      departmentId: departmentId || undefined,
      status: status || undefined,
      priority: priority || undefined,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      campus: campusFilter
    }),
    [debouncedSearch, departmentId, status, priority, dateFrom, dateTo, campusFilter]
  );

  const { data: requests, isLoading, refetch } = useRequests(filters);
  const filterCount = [departmentId, status, priority, dateFrom, dateTo].filter(Boolean).length;
  const hasFilters = filterCount > 0;
  const clearFilters = () => {
    setDepartmentId(''); setStatus(''); setPriority(''); setDateFrom(''); setDateTo('');
  };
  // What is late first, then the nearest deadline
  const groups = useMemo(() => groupRequests(requests ?? [], now), [requests, now]);

  const { toast } = useToast();
  const report = useArchiveFeedback();
  const { archiveRequests, restoreRequests } = useArchiveMutations();

  // Completed, cancelled or past requests in the list as currently filtered can move to the Archive
  const today = schoolToday();
  // No Archive buttons until the database has the archive columns (migration run)
  const archivable = useMemo(
    () => (hasArchiveColumns(requests) ? requests ?? [] : []).flatMap((request) => {
      const reason = requestArchiveReason(request, today);
      return reason ? [{ id: request.id, label: request.title, reason }] : [];
    }),
    [requests, today]
  );
  const archivableIds = new Set(archivable.map((item) => item.id));

  const archive = async (ids: string[]) => {
    try {
      const changed = await archiveRequests.mutateAsync(ids);
      report(changed, ids.length, 'archive.archivedCount', async () => {
        try {
          report(await restoreRequests.mutateAsync(ids), ids.length, 'archive.restoredCount');
        } catch {
          toast(t('common.errorGeneric'), 'error');
        }
      });
    } catch {
      toast(t('common.errorGeneric'), 'error');
    }
  };

  return (
    <div className="animate-page-in space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-navy-800 dark:text-white lg:text-3xl">{t('requests.title')}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('requests.subtitle')}</p>
        </div>
        {isEventsTeam && (
          <div className="flex flex-wrap items-center gap-2">
            <ArchiveSweep kind="requests" items={archivable} onArchive={archive} busy={archiveRequests.isPending} />
            <LinkButton to="/requests/new" variant="gold"><Plus className="h-4 w-4" /> {t('requests.newRequest')}</LinkButton>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <SearchField label={t('requests.searchPlaceholder')} value={search} onChange={setSearch} className="min-w-[220px] flex-1" />
        <Button variant={showFilters || hasFilters ? 'primary' : 'outline'} onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters}>
          <SlidersHorizontal className="h-4 w-4" /> {t('common.filters')}{hasFilters && ` · ${filterCount}`}
        </Button>
      </div>

      {showFilters && (
        <Card className="animate-slide-up p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Select label={t('common.department')} value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
              <option value="">{t('common.all')}</option>
              {(departments ?? []).map((d) => <option key={d.id} value={d.id}>{deptName(d)}</option>)}
            </Select>
            <Select label={t('common.status')} value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">{t('common.all')}</option>
              {REQUEST_STATUSES.map((s) => <option key={s} value={s}>{t(`taskStatus.${s}`)}</option>)}
            </Select>
            <Select label={t('common.priority')} value={priority} onChange={(e) => setPriority(e.target.value)}>
              <option value="">{t('common.all')}</option>
              {PRIORITIES.map((p) => <option key={p} value={p}>{t(`priority.${p}`)}</option>)}
            </Select>
            <Input label={`${t('requests.requestDate')} · ${t('events.dateFrom')}`} type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
            <Input label={`${t('requests.requestDate')} · ${t('events.dateTo')}`} type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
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
      ) : !requests ? (
        <LoadProblem onRetry={refetch} />
      ) : requests.length === 0 ? (
        <EmptyState
          icon={Inbox}
          message={hasFilters || search ? t('common.noResults') : t('requests.noRequests')}
          action={
            isEventsTeam && !hasFilters && !search ? (
              <LinkButton to="/requests/new" size="sm" variant="gold"><Plus className="h-4 w-4" /> {t('requests.newRequest')}</LinkButton>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-6">
          {groups.map((group, groupIndex) => {
            const before = groups.slice(0, groupIndex).reduce((sum, item) => sum + item.requests.length, 0);
            return (
              <section key={group.key} data-request-group={group.key} className="space-y-3">
                <ListHeading label={t(GROUP_LABEL[group.key])} count={group.requests.length} />
                {group.requests.map((request, i) => (
                  <RequestCard
                    key={request.id}
                    request={request}
                    department={(departments ?? []).find((d) => d.id === request.department_id)}
                    now={now}
                    index={before + i}
                    quiet={group.key === 'closed'}
                    actions={
                      isEventsTeam && archivableIds.has(request.id) ? (
                        <ArchiveItemButton
                          label={`${t('archive.archive')}: ${request.title}`}
                          disabled={archiveRequests.isPending}
                          onArchive={() => archive([request.id])}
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
