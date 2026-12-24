import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArchiveRestore, CalendarDays, ChevronRight, ClipboardList, FolderArchive, Inbox, MapPin, Trash2, X
} from 'lucide-react';
import {
  useArchivedEvents, useArchivedRequests, useArchiveMutations, type ArchivedEvent, type ArchivedRequest
} from '../hooks/useArchive';
import { useDepartments } from '../hooks/useDepartments';
import { useCampus } from '../contexts/CampusContext';
import { useLanguage } from '../i18n';
import { useToast } from '../components/ui/Toast';
import { Button } from '../components/ui/Button';
import { EventStatusBadge, TaskStatusBadge } from '../components/ui/Badge';
import { CampusBadge } from '../components/ui/CampusBadge';
import { EmptyState } from '../components/ui/EmptyState';
import { LoadProblem } from '../components/ui/LoadProblem';
import { SearchField } from '../components/ui/SearchField';
import { Segmented } from '../components/ui/Segmented';
import { ListSkeleton } from '../components/ui/Skeleton';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useArchiveFeedback, type ResultKey } from '../components/archive/ArchiveControls';
import { departmentIcon } from '../lib/constants';
import { eventLastDay, isArchiveSchemaMissing, restoreStatus } from '../lib/archive';
import { scheduleLabel } from '../lib/requestSchedule';
import { toneOf, toneVars } from '../lib/tone';
import { cn, fillTemplate, formatDate } from '../lib/utils';
import type { Department } from '../types';

type Tab = 'events' | 'requests';

function matchesSearch(term: string, values: Array<string | null | undefined>): boolean {
  return !term || values.some((value) => value?.toLowerCase().includes(term));
}

/**
 * The Archive folder: past and completed events and requests, out of the
 * working lists. Tick items to restore them or delete them.
 */
export function ArchivePage() {
  const { t, deptName } = useLanguage();
  const { toast } = useToast();
  const { campusFilter } = useCampus();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: Tab = searchParams.get('tab') === 'requests' ? 'requests' : 'events';

  const eventsQuery = useArchivedEvents(campusFilter);
  const requestsQuery = useArchivedRequests(campusFilter);
  const { data: departments } = useDepartments();
  const mutations = useArchiveMutations();
  const report = useArchiveFeedback();

  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Ticks never carry over to a different tab or campus
  useEffect(() => setSelected(new Set()), [tab, campusFilter]);

  const setTab = (next: Tab) => setSearchParams(next === 'requests' ? { tab: 'requests' } : {}, { replace: true });

  const deptById = useMemo(() => new Map((departments ?? []).map((d) => [d.id, d])), [departments]);
  const term = search.trim().toLowerCase();

  const visibleEvents = useMemo(
    () => (eventsQuery.data ?? []).filter((e) =>
      matchesSearch(term, [e.name, e.location, t(`categories.${e.category}` as never)])),
    [eventsQuery.data, term, t]
  );
  const visibleRequests = useMemo(
    () => (requestsQuery.data ?? []).filter((r) =>
      matchesSearch(term, [r.title, r.location, r.reference, deptName(deptById.get(r.department_id))])),
    [requestsQuery.data, term, deptName, deptById]
  );

  const isEvents = tab === 'events';
  const active = isEvents ? eventsQuery : requestsQuery;
  const visibleIds = isEvents ? visibleEvents.map((e) => e.id) : visibleRequests.map((r) => r.id);
  // Only rows on screen are ever acted on, so a search can never hide what is about to be deleted
  const chosen = visibleIds.filter((id) => selected.has(id));
  const allChosen = visibleIds.length > 0 && chosen.length === visibleIds.length;
  const someChosen = chosen.length > 0 && !allChosen;

  const selectAllRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = someChosen;
  }, [someChosen]);

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleAll = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      for (const id of visibleIds) {
        if (allChosen) next.delete(id);
        else next.add(id);
      }
      return next;
    });

  const busy = [
    mutations.restoreEvents, mutations.restoreRequests, mutations.deleteEvents, mutations.deleteRequests,
    mutations.archiveEvents, mutations.archiveRequests, mutations.undeleteEvents, mutations.undeleteRequests
  ].some((m) => m.isPending);

  /** Runs an Undo from a toast and reports its own outcome */
  const runUndo = async (action: () => Promise<number>, key: ResultKey, requested: number) => {
    try {
      report(await action(), requested, key);
    } catch {
      toast(t('common.errorGeneric'), 'error');
    }
  };

  const restore = async () => {
    const ids = chosen;
    try {
      if (isEvents) {
        const rows = (eventsQuery.data ?? []).filter((e) => ids.includes(e.id));
        const changed = await mutations.restoreEvents.mutateAsync(rows);
        report(changed, ids.length, 'archive.restoredCount', () =>
          runUndo(() => mutations.archiveEvents.mutateAsync(ids), 'archive.archivedCount', ids.length));
      } else {
        const changed = await mutations.restoreRequests.mutateAsync(ids);
        report(changed, ids.length, 'archive.restoredCount', () =>
          runUndo(() => mutations.archiveRequests.mutateAsync(ids), 'archive.archivedCount', ids.length));
      }
      setSelected(new Set());
    } catch {
      toast(t('common.errorGeneric'), 'error');
    }
  };

  const remove = async () => {
    const ids = chosen;
    try {
      const changed = isEvents
        ? await mutations.deleteEvents.mutateAsync(ids)
        : await mutations.deleteRequests.mutateAsync(ids);
      report(changed, ids.length, 'archive.deletedCount', () =>
        runUndo(
          () => (isEvents ? mutations.undeleteEvents.mutateAsync(ids) : mutations.undeleteRequests.mutateAsync(ids)),
          'archive.restoredCount',
          ids.length
        ));
      setSelected(new Set());
      setConfirmDelete(false);
    } catch {
      toast(t('common.errorGeneric'), 'error');
    }
  };

  return (
    <div className="animate-page-in space-y-5">
      <div>
        <h1 className="flex items-center gap-2.5 text-2xl font-extrabold tracking-tight text-navy-800 dark:text-white lg:text-3xl">
          <FolderArchive aria-hidden="true" className="h-7 w-7 text-navy-600 dark:text-gold-400" /> {t('archive.title')}
        </h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-500 dark:text-slate-400">{t('archive.subtitle')}</p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Segmented
          tabs
          stretch="phone"
          label={t('archive.title')}
          value={tab}
          onChange={setTab}
          options={[
            { value: 'events', label: t('nav.events'), icon: ClipboardList, count: eventsQuery.data?.length },
            { value: 'requests', label: t('nav.requests'), shortLabel: t('myDept.requests'), icon: Inbox, count: requestsQuery.data?.length }
          ]}
        />
        <SearchField label={t('archive.searchPlaceholder')} value={search} onChange={setSearch} className="flex-1" />
      </div>

      {visibleIds.length > 0 && (
        <div
          className={cn(
            'sticky top-16 z-10 flex min-h-[3.25rem] flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-4 py-2 shadow-sm backdrop-blur transition-colors duration-200',
            chosen.length > 0
              ? 'border-navy-300 bg-navy-50/95 dark:border-gold-500/50 dark:bg-slate-800/95'
              : 'border-slate-200 bg-white/95 dark:border-slate-700 dark:bg-slate-900/95'
          )}
        >
          <label className="flex min-h-8 [@media(pointer:coarse)]:min-h-10 cursor-pointer items-center gap-2.5 text-sm font-semibold tabular-nums text-slate-700 dark:text-slate-200">
            <input
              ref={selectAllRef}
              type="checkbox"
              checked={allChosen}
              onChange={toggleAll}
              className="h-5 w-5 cursor-pointer accent-navy-700 dark:accent-gold-400"
            />
            {chosen.length > 0 ? fillTemplate(t('archive.selectedCount'), { n: chosen.length }) : t('archive.selectAll')}
          </label>
          {/* What can be done appears with the first tick */}
          {chosen.length > 0 && (
            <div className="flex flex-1 origin-left animate-menu-in items-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
                <X className="h-4 w-4" /> {t('archive.clearSelection')}
              </Button>
              <span className="flex-1" />
              <Button variant="outline" size="sm" disabled={busy} onClick={restore}>
                <ArchiveRestore className="h-4 w-4" /> {t('archive.restore')}
              </Button>
              <Button variant="danger" size="sm" disabled={busy} onClick={() => setConfirmDelete(true)}>
                <Trash2 className="h-4 w-4" /> {t('archive.delete')}
              </Button>
            </div>
          )}
        </div>
      )}

      {active.isLoading ? (
        <ListSkeleton rows={3} />
      ) : active.error && isArchiveSchemaMissing(active.error as { code?: string; message?: string; details?: string }) ? (
        <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          {t('archive.needsSetup')}
        </p>
      ) : !active.data ? (
        <LoadProblem onRetry={active.refetch} />
      ) : visibleIds.length === 0 ? (
        <EmptyState
          icon={FolderArchive}
          message={term ? t('common.noResults') : t(isEvents ? 'archive.emptyEvents' : 'archive.emptyRequests')}
          action={term ? undefined : <p className="max-w-sm px-4 text-xs text-slate-500 dark:text-slate-400">{t('archive.emptyHint')}</p>}
        />
      ) : (
        <ul key={tab} className="grid animate-page-in gap-2.5">
          {isEvents
            ? visibleEvents.map((event) => (
                <ArchivedEventRow key={event.id} event={event} checked={selected.has(event.id)} onToggle={() => toggle(event.id)} />
              ))
            : visibleRequests.map((request) => (
                <ArchivedRequestRow
                  key={request.id}
                  request={request}
                  dept={deptById.get(request.department_id)}
                  checked={selected.has(request.id)}
                  onToggle={() => toggle(request.id)}
                />
              ))}
        </ul>
      )}

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={remove}
        title={fillTemplate(t(isEvents ? 'archive.deleteEventsTitle' : 'archive.deleteRequestsTitle'), { n: chosen.length })}
        message={t(isEvents ? 'archive.deleteEventsText' : 'archive.deleteRequestsText')}
        confirmLabel={t('archive.delete')}
        loading={mutations.deleteEvents.isPending || mutations.deleteRequests.isPending}
      />
    </div>
  );
}

/** "Archived 9 Oct 2026 by Name" */
function ArchivedLine({ at, by }: { at: string | null; by: { full_name: string } | null }) {
  const { t, lang } = useLanguage();
  if (!at) return null;
  return (
    <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
      {t('archive.archivedOn')} {formatDate(at, lang, 'd MMM yyyy')}
      {by?.full_name && <> {t('archive.by')} {by.full_name}</>}
    </p>
  );
}

function RowShell({ checked, onToggle, accent, href, children, label }: {
  checked: boolean; onToggle: () => void; accent: string; href: string; children: React.ReactNode; label: string;
}) {
  const { t } = useLanguage();
  return (
    <li
      className={cn(
        'relative flex items-stretch overflow-hidden rounded-2xl border shadow-card transition-[background-color,border-color,box-shadow] duration-200',
        checked
          ? 'border-navy-400 bg-navy-50/60 ring-2 ring-navy-500/20 dark:border-gold-500 dark:bg-slate-800/60 dark:ring-gold-400/20'
          : 'border-slate-200/80 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
      )}
    >
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5" style={{ backgroundColor: toneOf(accent).solid }} />
      <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 p-3.5 pl-5 sm:p-4 sm:pl-6">
        <input
          type="checkbox"
          checked={checked}
          onChange={onToggle}
          aria-label={label}
          className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-navy-700 dark:accent-gold-400"
        />
        <div className="min-w-0 flex-1">{children}</div>
      </label>
      <Link
        to={href}
        title={t('common.view')}
        aria-label={`${t('common.view')}: ${label}`}
        className="group/open flex w-12 shrink-0 items-center justify-center border-l border-slate-100 text-slate-500 transition-colors hover:bg-slate-50 hover:text-navy-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-navy-500 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-gold-300 dark:focus-visible:ring-gold-400"
      >
        <ChevronRight aria-hidden="true" className="h-5 w-5 transition-transform duration-200 group-hover/open:translate-x-0.5" />
      </Link>
    </li>
  );
}

function ArchivedEventRow({ event, checked, onToggle }: { event: ArchivedEvent; checked: boolean; onToggle: () => void }) {
  const { t, lang } = useLanguage();
  const last = eventLastDay(event);
  return (
    <RowShell checked={checked} onToggle={onToggle} accent={event.header_color || '#1a3c5e'} href={`/events/${event.id}`} label={event.name}>
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
        <p className="min-w-0 font-bold text-slate-800 dark:text-slate-100">{event.name}</p>
        <div className="flex flex-wrap items-center gap-1.5">
          <CampusBadge campus={event.campus} />
          <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
            {t('archive.restoresTo')} <EventStatusBadge status={restoreStatus(event)} />
          </span>
        </div>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <CalendarDays className="h-3.5 w-3.5" />
          {formatDate(event.event_date, lang, 'd MMM yyyy')}
          {last !== event.event_date && <> – {formatDate(last, lang, 'd MMM yyyy')}</>}
        </span>
        {event.location && (
          <span className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" /> {event.location}</span>
        )}
        <span>{event.task_count} {t(event.task_count === 1 ? 'archive.task' : 'archive.tasks')}</span>
      </div>
      <ArchivedLine at={event.archived_at} by={event.archived_by_profile} />
    </RowShell>
  );
}

function ArchivedRequestRow({ request, dept, checked, onToggle }: {
  request: ArchivedRequest; dept: Department | undefined; checked: boolean; onToggle: () => void;
}) {
  const { t, lang, deptName } = useLanguage();
  const Icon = departmentIcon(dept?.icon ?? 'users');
  const due = request.due_at || request.due_date;
  return (
    <RowShell checked={checked} onToggle={onToggle} accent={dept?.color ?? '#64748b'} href={`/requests/${request.id}`} label={request.title}>
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
        <p className="min-w-0 font-bold text-slate-800 dark:text-slate-100">{request.title}</p>
        <div className="flex flex-wrap items-center gap-1.5">
          <CampusBadge campus={request.campus} />
          <TaskStatusBadge status={request.status} />
        </div>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
        {dept && (
          <span className="inline-flex items-center gap-1.5 font-semibold text-[color:var(--tone-ink)] dark:text-[color:var(--tone-ink-dark)]" style={toneVars(dept.color) as React.CSSProperties}>
            <Icon className="h-3.5 w-3.5" /> {deptName(dept)}
          </span>
        )}
        <span className="inline-flex items-center gap-1.5">
          <CalendarDays className="h-3.5 w-3.5" /> {scheduleLabel(request.setup_datetime ?? request.request_date, lang)}
        </span>
        {due && <span>{t('requests.dueDate')}: {scheduleLabel(due, lang)}</span>}
        {request.location && (
          <span className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" /> {request.location}</span>
        )}
        {request.reference && <span>{t('requests.reference')}: {request.reference}</span>}
      </div>
      <ArchivedLine at={request.archived_at ?? null} by={request.archived_by_profile} />
    </RowShell>
  );
}
