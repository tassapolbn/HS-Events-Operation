import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Building2, ClipboardList, Inbox } from 'lucide-react';
import { useMyDepartmentTasks, useTaskMutations } from '../hooks/useTasks';
import { useNow } from '../hooks/useNow';
import { useRequests } from '../hooks/useRequests';
import { activeRequestCounts, activeRequestTotal } from '../lib/requestAlerts';
import { useDepartments } from '../hooks/useDepartments';
import { useAuth } from '../contexts/AuthContext';
import { useCampus } from '../contexts/CampusContext';
import { useLanguage, type TKey } from '../i18n';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { ListHeading } from '../components/ui/ListHeading';
import { LoadProblem } from '../components/ui/LoadProblem';
import { Segmented } from '../components/ui/Segmented';
import { ListSkeleton } from '../components/ui/Skeleton';
import { useToast } from '../components/ui/Toast';
import { JobGroupCard, type MyJob } from '../components/department/JobGroupCard';
import { RequestCard } from '../components/requests/RequestCard';
import { schoolToday } from '../lib/archive';
import { departmentIcon } from '../lib/constants';
import { keepFocus } from '../lib/keepFocus';
import { groupJobs } from '../lib/myJobs';
import { groupRequests, type RequestGroupKey } from '../lib/requestDue';
import { fillTemplate, readableTextColor } from '../lib/utils';

/** Long enough to see the tick, before the job moves down to the done ones */
const SETTLE_MS = 900;

const REQUEST_GROUPS: Record<RequestGroupKey, TKey> = {
  late: 'requests.groupLate',
  open: 'requests.groupOpen',
  closed: 'requests.groupClosed'
};

export function MyDepartmentPage() {
  const { t, deptName } = useLanguage();
  const { profile } = useAuth();
  const { campus, campusFilter, setCampus } = useCampus();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') === 'requests' ? 'requests' : 'tasks';
  const setTab = (next: 'tasks' | 'requests') => setSearchParams(previous => {
    const params = new URLSearchParams(previous);
    params.set('tab', next);
    return params;
  }, { replace: true });

  const { data: departments } = useDepartments();
  const dept = (departments ?? []).find((d) => d.id === profile?.department_id);
  const { data: allTasks, isLoading: tasksLoading, refetch: readTasks } = useMyDepartmentTasks(profile?.department_id);
  const { data: allRequests, isLoading: requestsLoading, refetch: readRequests } = useRequests(
    profile?.department_id ? { departmentId: profile.department_id } : {}
  );
  const tasks = useMemo(
    () => campusFilter === undefined ? allTasks : allTasks?.filter((job) => job.events.campus === campusFilter),
    [allTasks, campusFilter]
  );
  const requests = useMemo(
    () => campusFilter === undefined ? allRequests : allRequests?.filter((request) => request.campus === campusFilter),
    [allRequests, campusFilter]
  );
  const showAll = () => {
    flushSync(() => setCampus('ALL'));
    // The empty-state button is gone; continue from the chosen tab.
    document.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus({ preventScroll: true });
  };
  const now = useNow(60_000);
  const today = schoolToday(now);

  // A job just ticked stays where it is for a moment, so the tick is seen
  const queryClient = useQueryClient();
  const { updateTask } = useTaskMutations();
  const [settling, setSettling] = useState<Set<string>>(() => new Set());
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((timer) => window.clearTimeout(timer)), []);
  const settle = useCallback((id: string, on: boolean) => setSettling((before) => {
    const next = new Set(before);
    if (on) next.add(id);
    else next.delete(id);
    return next;
  }), []);
  const setStatus = async (id: string, status: MyJob['status']) => {
    await updateTask.mutateAsync({ id, status });
    // The list knows at once; it is read again in the background
    queryClient.setQueryData<MyJob[]>(['my-tasks', profile?.department_id], (list) => list?.map((job) => (job.id === id ? { ...job, status } : job)));
  };
  const tick = async (job: MyJob, done: boolean) => {
    if (done) settle(job.id, true);
    try {
      await setStatus(job.id, done ? 'completed' : 'not_started');
      if (!done) return;
      timers.current.push(window.setTimeout(() => keepFocus('[data-job-tick]', () => settle(job.id, false)), SETTLE_MS));
      toast(fillTemplate(t('myDept.jobDone'), { name: job.title }), 'success', {
        label: t('myDept.undo'),
        onClick: () => {
          settle(job.id, false);
          setStatus(job.id, job.status).catch(() => toast(t('common.errorGeneric'), 'error'));
        }
      });
    } catch {
      settle(job.id, false);
      toast(t('common.errorGeneric'), 'error');
    }
  };

  const groups = useMemo(
    () => groupJobs(((tasks ?? []) as MyJob[]).map((job) => (settling.has(job.id) ? { ...job, status: 'not_started' as const } : job)), today),
    [tasks, settling, today]
  );
  const requestGroups = useMemo(() => groupRequests(requests ?? [], now), [requests, now]);

  // Right after signing in it takes a moment to know who this is
  if (!profile) return <ListSkeleton />;
  if (!profile.department_id) {
    return <EmptyState icon={Building2} message={t('myDept.noDepartment')} />;
  }

  const Icon = departmentIcon(dept?.icon ?? 'users');
  const requestCount = activeRequestTotal(activeRequestCounts(requests ?? []), profile.department_id);
  const openJobs = groups.reduce((sum, group) => sum + group.open.filter((job) => !settling.has(job.id)).length, 0);
  const tasksElsewhere = campusFilter !== undefined && tasks?.length === 0 && !!allTasks?.length;
  const requestsElsewhere = campusFilter !== undefined && requests?.length === 0 && !!allRequests?.length;
  const ahead = groups.filter((group) => !group.past);
  const over = groups.filter((group) => group.past);

  return (
    <div className="animate-page-in space-y-5">
      <div className="flex items-center gap-3.5">
        {dept && (
          <span
            aria-hidden="true"
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl shadow-sm ring-1 ring-inset ring-black/5 dark:ring-white/10"
            style={{ backgroundColor: dept.color, color: readableTextColor(dept.color) }}
          >
            <Icon className="h-7 w-7" />
          </span>
        )}
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{t('myDept.title')}</p>
          <h1 className="text-2xl font-extrabold leading-tight tracking-tight text-navy-800 dark:text-white lg:text-3xl">{deptName(dept)}</h1>
        </div>
      </div>

      <Segmented
        tabs
        stretch="phone"
        label={t('myDept.title')}
        value={tab}
        onChange={setTab}
        options={[
          { value: 'tasks', label: t('myDept.eventTasks'), icon: ClipboardList, count: tasks && openJobs > 0 ? openJobs : undefined },
          {
            value: 'requests',
            label: t('myDept.requests'),
            icon: Inbox,
            count: requestCount > 0 ? requestCount : undefined,
            ariaLabel: requestCount > 0 ? `${t('myDept.requests')}, ${t('requestAlerts.active').replace('{count}', String(requestCount))}` : undefined
          }
        ]}
      />

      {tab === 'tasks' &&
        (tasksLoading ? (
          <ListSkeleton />
        ) : !tasks ? (
          <LoadProblem onRetry={readTasks} />
        ) : groups.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            message={tasksElsewhere ? fillTemplate(t('myDept.noTasksHere'), { campus }) : t('myDept.noTasks')}
            action={tasksElsewhere && <Button variant="outline" size="sm" onClick={showAll}>{t('myDept.showAll')}</Button>}
          />
        ) : (
          <div role="tabpanel" className="space-y-6">
            {[{ key: 'ahead', label: t('myDept.ahead'), list: ahead }, { key: 'over', label: t('myDept.over'), list: over }]
              .filter((part) => part.list.length > 0)
              .map((part) => (
                <section key={part.key} className="space-y-3">
                  <ListHeading label={part.label} count={part.list.length} />
                  {part.list.map((group, i) => (
                    <JobGroupCard
                      key={group.event.id}
                      group={group}
                      today={today}
                      index={part.key === 'over' ? ahead.length + i : i}
                      settling={settling}
                      onTick={(job, done) => void tick(job, done)}
                    />
                  ))}
                </section>
              ))}
          </div>
        ))}

      {tab === 'requests' &&
        (requestsLoading ? (
          <ListSkeleton />
        ) : !requests ? (
          <LoadProblem onRetry={readRequests} />
        ) : requestGroups.length === 0 ? (
          <EmptyState
            icon={Inbox}
            message={requestsElsewhere ? fillTemplate(t('myDept.noRequestsHere'), { campus }) : t('requests.noRequests')}
            action={requestsElsewhere && <Button variant="outline" size="sm" onClick={showAll}>{t('myDept.showAll')}</Button>}
          />
        ) : (
          <div role="tabpanel" className="space-y-6">
            {requestGroups.map((group, groupIndex) => (
              <section key={group.key} className="space-y-3">
                <ListHeading label={t(REQUEST_GROUPS[group.key])} count={group.requests.length} />
                {group.requests.map((request, i) => (
                  <RequestCard
                    key={request.id}
                    request={request}
                    now={now}
                    index={requestGroups.slice(0, groupIndex).reduce((sum, item) => sum + item.requests.length, 0) + i}
                    quiet={group.key === 'closed'}
                  />
                ))}
              </section>
            ))}
          </div>
        ))}
    </div>
  );
}
