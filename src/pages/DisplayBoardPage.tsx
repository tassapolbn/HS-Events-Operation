import { searchEvents, searchRequests } from '../lib/boardSearch';
import { activeRequestCounts, activeRequestTotal } from '../lib/requestAlerts';
import { useSearchParams } from 'react-router-dom';
import { Suspense, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type ComponentType, type CSSProperties } from 'react';
import { CalendarDays, ChevronDown, ChevronRight, Inbox, Printer } from 'lucide-react';
import { boardDepartmentKey, resolveBoardDepartment } from '../lib/boardDepartment';
import { useAutoScroll } from '../hooks/useAutoScroll';
import { useDisplayDepartments, useDisplayEvents, useDisplayRequests } from '../hooks/usePublicDisplay';
import { useDisplayLiveUpdates } from '../hooks/useDisplayLiveUpdates';
import { useBoardAnnouncements } from '../hooks/useAnnouncements';
import { AnnouncementBanner } from '../components/announcements/AnnouncementBanner';
import { DayAlertBar } from '../components/calendar/DayAlertBar';
import { calendarFromBoard, todayTomorrowAlerts } from '../lib/calendarDays';
import { schoolToday } from '../lib/archive';
import { useAutoUpdate } from '../hooks/useAutoUpdate';
import { DisplayShell, type DisplayScale, type DisplayTab } from '../components/display/DisplayShell';
import { EventsBoard } from '../components/display/EventsBoard';
import { BoardProblem } from '../components/display/BoardProblem';
import { NowNextStrip } from '../components/display/NowNextStrip';
import { DepartmentPrintSheet } from '../components/display/DepartmentPrintSheet';
import { nowAndNext, openJobsByDepartment } from '../lib/boardToday';
import { BoardInlineEditContext } from '../components/display/BoardEditableText';
import { RequestsBoard } from '../components/display/RequestsBoard';
import { BoardScopeToggle } from '../components/display/BoardScopeToggle';
import { BOARD_SCOPE_KEY, blockIsDone, readBoardScope, requestIsDone, type BoardScope } from '../lib/boardScope';
import { sessionTimeline } from '../lib/sessionTimeline';
import { AttachmentViewer } from '../components/display/AttachmentViewer';
import { EmptyState } from '../components/ui/EmptyState';
import { useAuth } from '../contexts/AuthContext';
import { useLightModeOnly } from '../contexts/ThemeContext';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { useLanguage } from '../i18n';
import { CAMPUS_NAMES, departmentIcon } from '../lib/constants';
import { lazyPage } from '../lib/lazyPage';
import { cannotLoad } from '../lib/loadState';
import { TONE_CHIP, toneVars } from '../lib/tone';
import { cn } from '../lib/utils';
import type { Campus, DisplayDepartment, DisplayEvent, DisplaySession, DisplayTask, EventSession } from '../types';

// Only the Events team edits on the board, so only they download the forms
const EventEditModal = lazyPage(() => import('../components/display/EventEditModal').then((file) => file.EventEditModal));
const TaskEditModal = lazyPage(() => import('../components/display/TaskEditModal').then((file) => file.TaskEditModal));
const SessionFormModal = lazyPage(() => import('../components/events/SessionFormModal').then((file) => file.SessionFormModal));

const SCALE_KEY = 'eventops.display.scale';
const SCALE_FONT: Record<DisplayScale, string> = {
  small: '13px',
  medium: '16px',
  large: '18px',
  xlarge: '21px'
};

type EditTarget =
  | { kind: 'event'; event: DisplayEvent }
  | { kind: 'session'; event: DisplayEvent; session: DisplaySession }
  | { kind: 'task'; event: DisplayEvent; task: DisplayTask };

/** Heading above each panel in the combined department view. */
function PanelHeading({
  icon: Icon,
  title,
  department
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  department: DisplayDepartment | null;
}) {
  const { deptName } = useLanguage();
  const color = department?.color ?? '#1a3c5e';
  return (
    <div className="flex min-w-0 items-center gap-2.5" style={toneVars(color) as CSSProperties}>
      <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', TONE_CHIP)}>
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        {department && <p className="truncate text-sm font-extrabold leading-tight text-[color:var(--tone-ink)]">{deptName(department)}</p>}
        <h2 className="truncate text-lg font-extrabold leading-tight tracking-tight text-slate-900">{title}</h2>
      </div>
    </div>
  );
}

/** Public display board with Events / Department Requests tabs. No login required. */
export function DisplayBoardPage({
  initialTab = 'events',
  campus
}: {
  initialTab?: DisplayTab;
  campus?: Campus;
}) {
  const { t, lang, deptName } = useLanguage();
  const th = lang === 'th';
  const requestsSection = useRef<HTMLElement>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const [presenting, setPresenting] = useState(() => searchParams.get('tv') === '1');
  const restoredDepartment = useRef<string | null>(null);
  const autoScroll = useAutoScroll(presenting);
  const exitPresentation = useCallback(() => {
    setPresenting(false);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  }, []);
  const togglePresentation = () => {
    if (presenting) {
      exitPresentation();
      return;
    }
    setEditing(null);
    setPresenting(true);
    try {
      void document.documentElement.requestFullscreen().catch(() => {});
    } catch {
      // Presentation also works in browsers that do not support fullscreen.
    }
  };
  useEffect(() => {
    if (!presenting) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') exitPresentation();
    };
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) setPresenting(false);
    };
    window.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
    };
  }, [presenting, exitPresentation]);
  const requestId = searchParams.get('request') || '';
  const eventId = requestId ? '' : searchParams.get('event') || '';
  const taskId = eventId ? searchParams.get('task') || '' : '';
  const focused = Boolean(requestId || eventId);
  const { isEventsTeam } = useAuth();
  // The board is always read in light, whatever the device or the browser prefers
  useLightModeOnly();
  const [tab, setTab] = useState<DisplayTab>(initialTab);
  const [selectedDept, setSelectedDept] = useState('');
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  // Active / Done splits finished work away from work that still has to happen
  const [scope, setScope] = useState<BoardScope>(readBoardScope);
  const [scale, setScale] = useState<DisplayScale>(() => {
    const saved = localStorage.getItem(SCALE_KEY);
    return saved === 'small' || saved === 'large' || saved === 'xlarge' ? saved : 'medium';
  });

  useEffect(() => {
    try {
      localStorage.setItem(BOARD_SCOPE_KEY, scope);
    } catch {
      // Storage can be blocked on a shared display; the choice just lasts this visit
    }
  }, [scope]);

  // Live editing, only ever active for a signed-in events-team member
  const [editing, setEditing] = useState<EditTarget | null>(null);
  const closeEditor = () => setEditing(null);


  // The whole board is sized in rem units, so scaling the root font size
  // scales text, cards, icons, badges and spacing together.
  useEffect(() => {
    document.documentElement.style.fontSize = SCALE_FONT[scale];
    localStorage.setItem(SCALE_KEY, scale);
    return () => {
      document.documentElement.style.fontSize = '';
    };
  }, [scale]);

  // Reload only when the Events team changes something, never on a timer
  const live = useDisplayLiveUpdates(campus);

  // Pick up new releases by itself, but never while someone is editing or searching
  useAutoUpdate(editing !== null || search.trim() !== '');

  // Re-read the clock every 30 seconds so the Active / Done counts follow the
  // time of day even when no new data arrives.
  const [clockTick, setClockTick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setClockTick((tick) => tick + 1), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const departmentsQuery = useDisplayDepartments();
  const departments = departmentsQuery.data;
  useEffect(() => {
    const key = boardDepartmentKey(campus);
    if (!departments || focused || restoredDepartment.current === key) return;
    restoredDepartment.current = key;
    if (searchParams.has('dept')) {
      const resolved = resolveBoardDepartment(searchParams.get('dept'), departments);
      if (resolved !== null) setSelectedDept(resolved);
      return;
    }
    try {
      const saved = localStorage.getItem(key);
      setSelectedDept(departments.some((dept) => dept.id === saved) ? saved! : '');
    } catch {
      // Storage can be blocked on a shared display.
    }
  }, [departments, focused, campus, searchParams]);
  const announcementsQuery = useBoardAnnouncements(campus);
  const announcements = announcementsQuery.data;
  const rawEventsQuery = useDisplayEvents(campus, eventId);
  const rawRequestsQuery = useDisplayRequests(campus);
  const requestCounts = useMemo(() => activeRequestCounts(rawRequestsQuery.data ?? []), [rawRequestsQuery.data]);
  const requestTotal = activeRequestTotal(requestCounts);
  const departmentRequestCount = activeRequestTotal(requestCounts, selectedDept);
  const openCounts = useMemo(() => openJobsByDepartment(rawEventsQuery.data ?? [], schoolToday()), [rawEventsQuery.data, clockTick]);
  const liveSchedule = useMemo(() => {
    const now = Date.now();
    return nowAndNext(rawEventsQuery.data ?? [], now, schoolToday(now));
  }, [rawEventsQuery.data, clockTick]);
  const filteredEvents = useMemo(() => searchEvents(rawEventsQuery.data ?? [], deferredSearch, departments ?? []), [rawEventsQuery.data, deferredSearch, departments]);
  const filteredRequests = useMemo(() => searchRequests(rawRequestsQuery.data ?? [], deferredSearch, departments ?? []), [rawRequestsQuery.data, deferredSearch, departments]);
  const eventsQuery = { ...rawEventsQuery, data: focused ? rawEventsQuery.data : filteredEvents };
  const requestsQuery = { ...rawRequestsQuery, data: focused ? rawRequestsQuery.data : filteredRequests };

  // What is on today and tomorrow, from everything on this board, whatever is searched or chosen
  const boardAlerts = useMemo(() => {
    const { events, sessions } = calendarFromBoard(rawEventsQuery.data ?? []);
    return todayTomorrowAlerts(events, sessions, schoolToday());
    // clockTick moves the bar on to the next day at midnight
  }, [rawEventsQuery.data, clockTick]);

  const departmentList = departments ?? [];
  const active = requestId ? requestsQuery : eventId ? eventsQuery : tab === 'events' ? eventsQuery : requestsQuery;
  // Never an empty board when the truth is that it could not be read
  const eventsMissing = cannotLoad(departmentsQuery) || cannotLoad(rawEventsQuery);
  const requestsMissing = cannotLoad(departmentsQuery) || cannotLoad(rawRequestsQuery);
  const linkedEvent = eventsQuery.data?.find(event => event.id === eventId);
  const linkedRequest = requestsQuery.data?.find(request => request.id === requestId);
  const targetAvailable = requestId ? Boolean(linkedRequest) : Boolean(linkedEvent && (!taskId || linkedEvent.tasks.some(task => task.id === taskId)));
  const exitFocus = () => { setSearchParams({}); setSelectedDept(''); setTab(requestId ? 'requests' : 'events'); setSearch(''); };

  const canEdit = isEventsTeam;
  const boardEditMode = canEdit && !presenting;
  const editProps = {
    editMode: boardEditMode,
    presenting,
    // The whole feed, before any search, so live animations never mistake a search for new work
    liveEvents: rawEventsQuery.data,
    onEditEvent: (event: DisplayEvent) => setEditing({ kind: 'event', event }),
    onEditSession: (event: DisplayEvent, session: DisplaySession) => setEditing({ kind: 'session', event, session }),
    onEditTask: (event: DisplayEvent, task: DisplayTask) => setEditing({ kind: 'task', event, task })
  };

  // Selecting a department shows its event work and its requests side by side,
  // so requests that live on a separate tab are no longer overlooked.
  const combined = Boolean(selectedDept);
  // From this width (Tailwind's xl) they stand beside each other; below it the requests come last
  const besideRequests = useMediaQuery('(min-width: 1280px)');
  const selectedDepartment = departmentList.find((d) => d.id === selectedDept) ?? null;
  const hasDeptEventWork = (eventsQuery.data ?? []).some((ev) =>
    ev.tasks.some((task) => task.department_id === selectedDept)
  );

  /** Above a department's event work: what it is, and its job sheet for the printer */
  const workHeading = (
    <div className="flex min-w-0 items-center justify-between gap-3 max-sm:w-full sm:mr-auto">
      <PanelHeading icon={CalendarDays} title={t('display.eventWork')} department={selectedDepartment} />
      {!presenting && (
        <button type="button" onClick={() => window.print()} className="flex min-h-10 shrink-0 items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-navy-900 transition-colors hover:border-navy-300 hover:bg-navy-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500">
          <Printer aria-hidden className="h-4 w-4" />{th ? 'พิมพ์ใบงาน' : 'Print job sheet'}
        </button>
      )}
    </div>
  );

  const sessionForModal: EventSession | null =
    editing?.kind === 'session' ? { ...editing.session, event_id: editing.event.id } : null;

  // How much sits on each side of the Active / Done switch right now
  const scopeCounts = (() => {
    const now = Date.now();
    let active = 0;
    let done = 0;
    if (tab === 'events' || combined) {
      for (const entry of sessionTimeline(eventsQuery.data ?? [], selectedDept)) {
        const isDone = blockIsDone(
          entry.block.session,
          entry.block.session?.session_date ?? entry.date,
          entry.block.tasks,
          now
        );
        if (isDone) done += 1;
        else active += 1;
      }
    }
    if (tab === 'requests' || combined) {
      for (const request of requestsQuery.data ?? []) {
        if (selectedDept && request.department_id !== selectedDept) continue;
        if (requestIsDone(request)) done += 1;
        else active += 1;
      }
    }
    return { active, done };
  })();

  const selectDepartment = (next: string) => {
    if (focused) setSearchParams({});
    const key = boardDepartmentKey(campus);
    restoredDepartment.current = key;
    setSelectedDept(next);
    try {
      localStorage.setItem(key, next);
    } catch {
      // The choice still applies when storage is unavailable.
    }
  };

  const notices = announcements ?? [];
  const requestPill = 'mt-0.5 inline-flex min-h-8 items-center gap-1.5 self-start justify-self-start whitespace-nowrap rounded-md bg-amber-100 px-2.5 text-sm font-extrabold uppercase tracking-wide text-amber-950 [@media(pointer:coarse)]:min-h-10';
  const requestChip = cn('inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm font-bold sm:max-w-full', TONE_CHIP);
  const requestButton = cn(requestChip, 'transition-[filter,transform] duration-200 hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 active:scale-[0.97] [@media(pointer:coarse)]:min-h-10');
  const requestWord = <><Inbox aria-hidden className="h-4 w-4 shrink-0" />{th ? 'คำขอ' : 'Requests'}</>;
  /** Under today and tomorrow: which departments still have open requests, or how many the chosen one has */
  const requestsRow = combined ? (!presenting && !besideRequests && departmentRequestCount > 0 ? {
    label: <span className={requestPill}>{requestWord}</span>,
    items: (
      <button
        type="button"
        title={th ? 'ดูคำขอ' : 'Show requests'}
        className={requestButton}
        style={toneVars(selectedDepartment?.color) as CSSProperties}
        onClick={() => requestsSection.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })}
      >
        {th ? `ยังเปิดอยู่ ${departmentRequestCount} รายการ` : departmentRequestCount === 1 ? '1 open request' : `${departmentRequestCount} open requests`}<ChevronDown aria-hidden className="h-4 w-4" />
      </button>
    )
  } : null) : tab === 'events' && requestTotal > 0 ? {
    label: presenting ? <span className={requestPill}>{requestWord}</span> : (
      <button type="button" onClick={() => setTab('requests')} title={th ? 'ดูคำขอ' : 'View requests'} className={cn(requestPill, 'group transition-colors hover:bg-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600')}>
        {requestWord}<ChevronRight aria-hidden className="-mx-1 h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 max-sm:hidden" />
      </button>
    ),
    items: departmentList.filter(dept => requestCounts[dept.id] > 0).map((dept) => {
      const Icon = departmentIcon(dept.icon);
      const inside = <><Icon aria-hidden className="h-4 w-4 shrink-0" /><span className="min-w-0 break-words">{deptName(dept)}</span> <span className="tabular-nums">{requestCounts[dept.id]}</span></>;
      return presenting ? <span key={dept.id} className={requestChip} style={toneVars(dept.color) as CSSProperties}>{inside}</span> : (
        <button type="button" key={dept.id} onClick={() => selectDepartment(dept.id)} title={th ? 'ดูงานและคำขอของแผนกนี้' : 'Show the work and requests of this department'} className={requestButton} style={toneVars(dept.color) as CSSProperties}>
          {inside}
        </button>
      );
    })
  } : null;
  const hasDayCard = boardAlerts.length > 0 || requestsRow !== null;
  const missing = [departmentsQuery, rawEventsQuery, rawRequestsQuery].filter(cannotLoad);
  const problem = <BoardProblem presenting={presenting} retrying={missing.some((query) => query.isFetching)} onRetry={() => missing.forEach((query) => void query.refetch())} />;

  const scopeToggle = !presenting && (
    <BoardScopeToggle scope={scope} onChange={setScope} activeCount={scopeCounts.active} doneCount={scopeCounts.done}
      extraHint={combined ? t('display.combinedHint') : undefined}
      note={combined || tab === 'requests' ? undefined : th ? 'เลือกแผนกเพื่อดูงานของทีม · ติ๊กงานเมื่อทำเสร็จแล้ว' : 'Choose your department · Tick a job when it is done'}
      inline={!combined && tab === 'events'}
    />
  );

  return (
    <>
    <DisplayShell
      className={selectedDepartment && !focused ? 'print:hidden' : undefined}
      autoScroll={autoScroll}
      openCounts={openCounts}
      requestCounts={requestCounts}
      tab={requestId ? 'requests' : eventId ? 'events' : tab}
      onTabChange={(next) => { if (focused) setSearchParams({}); setTab(next); }}
      search={search}
      onSearch={(value) => { if (focused) { setTab(requestId ? 'requests' : 'events'); setSearchParams({}); } setSearch(value); }}
      scale={scale}
      onScaleChange={setScale}
      departments={departmentList}
      selectedDepartmentId={focused ? '' : selectedDept}
      onSelectDepartment={selectDepartment}
      presenting={presenting}
      onTogglePresentation={togglePresentation}
      onRefresh={() => {
        if (!departments) departmentsQuery.refetch();
        eventsQuery.refetch();
        requestsQuery.refetch();
        announcementsQuery.refetch();
      }}
      refreshing={active.isFetching}
      updatedAt={active.dataUpdatedAt ? new Date(active.dataUpdatedAt) : null}
      live={missing.length > 0 || active.isError ? 'offline' : live}
      canEdit={canEdit}
      campusName={campus ? CAMPUS_NAMES[campus] : undefined}
    >
      <BoardInlineEditContext.Provider value={!presenting}>
      {presenting && <NowNextStrip schedule={liveSchedule} departments={departmentList} />}
      {!focused && (hasDayCard || notices.length > 0) && (
        <div className={cn('mb-4 grid grid-cols-[minmax(0,1fr)] gap-3', hasDayCard && notices.length > 0 && 'xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]', notices.length > 2 && 'xl:items-start')}>
          {/* What is on today and tomorrow, and the requests departments are still waiting for */}
          {hasDayCard && <DayAlertBar alerts={boardAlerts} size="board" extra={requestsRow} />}
          {/* Today's notices from the Events team */}
          {notices.length > 0 && (
            <div className="grid min-w-0 gap-2" data-board-announcements>
              {notices.map((item) => (
                <AnnouncementBanner key={item.id} message={item.message} tone={item.tone} size="board" />
              ))}
            </div>
          )}
        </div>
      )}
      {!presenting && search.trim() && <p role="status" className="mb-4 text-sm text-slate-600">{lang === 'th' ? 'ผลการค้นหาในบอร์ดนี้' : 'Search results on this board'}: “{search}” <button className="ml-2 rounded-lg px-3 py-2 font-semibold text-navy-800 underline" onClick={() => setSearch('')}>{lang === 'th' ? 'ล้างคำค้น' : 'Clear'}</button></p>}
      {active.isError && !(active === requestsQuery ? requestsMissing : eventsMissing) && (
        <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 font-semibold text-red-800">
          {th ? 'อัปเดตบอร์ดไม่สำเร็จ ข้อมูลที่เห็นอาจไม่ใช่ล่าสุด ระบบกำลังลองใหม่ให้เอง' : 'The board could not be updated, so this may be out of date. It keeps trying by itself.'}
        </p>
      )}
      {focused ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gold-300 bg-gold-50 p-4">
            <p className="font-semibold text-navy-900">{lang === 'th' ? 'งานจากอีเมลแจ้งเตือน' : 'Job from your notification'}</p>
            <button className="rounded-lg bg-navy-900 px-4 py-2 font-semibold text-white" onClick={exitFocus}>{lang === 'th' ? 'ดูงานทั้งหมด' : 'View all work'}</button>
          </div>
          {(requestId ? requestsMissing : eventsMissing) ? (
            problem
          ) : !active.isLoading && !targetAvailable ? (
            <p role="status" className="rounded-xl border bg-white p-6">{lang === 'th' ? 'งานนี้ไม่แสดงบนบอร์ดแล้ว อาจถูกซ่อน เก็บถาวร หรืออยู่นอกช่วงวันที่แสดง กรุณาติดต่อทีม Events' : 'This job is no longer available on this board. It may be hidden, archived or outside the display period. Please contact the Events Team.'}</p>
          ) : requestId ? (
            <RequestsBoard requests={linkedRequest ? [linkedRequest] : undefined} departments={departmentList} selectedDept="" isLoading={requestsQuery.isLoading} scope={linkedRequest && requestIsDone(linkedRequest) ? 'done' : 'active'} layout="list" />
          ) : (
            <EventsBoard key={`${eventId}:${taskId}`} events={linkedEvent ? [linkedEvent] : undefined} departments={departmentList} selectedDept="" isLoading={eventsQuery.isLoading} focusEventId={eventId} focusTaskId={taskId} {...editProps} />
          )}
        </div>
      ) : (combined || tab === 'events' ? eventsMissing : requestsMissing) ? (
        problem
      ) : combined ? (
        <div className="space-y-4">
          {scopeToggle}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
            <section className="min-w-0 space-y-3 xl:col-span-3">
              {(presenting || !(eventsQuery.isLoading || hasDeptEventWork)) && workHeading}
              {eventsQuery.isLoading || hasDeptEventWork ? (
                <EventsBoard
                  toolbarStart={workHeading}
                  events={eventsQuery.data}
                  departments={departmentList}
                  selectedDept={selectedDept}
                  isLoading={eventsQuery.isLoading}
                  scope={scope}
                  {...editProps}
                />
              ) : (
                <EmptyState icon={CalendarDays} message={t('display.noDeptEvents')} />
              )}
            </section>
            <section ref={requestsSection} id="department-requests" className="min-w-0 scroll-mt-[calc(var(--board-sticky-top)+1rem)] space-y-4 xl:col-span-2">
              <PanelHeading icon={Inbox} title={t('display.deptRequests')} department={selectedDepartment} />
              {requestsMissing ? problem : (
                <RequestsBoard
                  requests={requestsQuery.data}
                  departments={departmentList}
                  selectedDept={selectedDept}
                  isLoading={requestsQuery.isLoading}
                  scope={scope}
                  layout="list"
                />
              )}
            </section>
          </div>
        </div>
      ) : tab === 'events' ? (
        <div className="space-y-5">
          <EventsBoard
            toolbarStart={scopeToggle}
            events={eventsQuery.data}
            departments={departmentList}
            selectedDept={selectedDept}
            isLoading={eventsQuery.isLoading}
            scope={scope}
            {...editProps}
          />
        </div>
      ) : (
        <div className="space-y-5">
          {scopeToggle}
          <RequestsBoard
            requests={requestsQuery.data}
            departments={departmentList}
            selectedDept={selectedDept}
            isLoading={requestsQuery.isLoading}
            scope={scope}
          />
        </div>
      )}

      {/* Live editing dialogs, only reachable by a signed-in events-team member */}
      {canEdit && (
        <Suspense fallback={null}>
          <EventEditModal
            open={editing?.kind === 'event'}
            onClose={closeEditor}
            event={editing?.kind === 'event' ? editing.event : null}
          />
          <SessionFormModal
            open={editing?.kind === 'session'}
            onClose={closeEditor}
            eventId={editing?.event.id ?? ''}
            eventDate={editing?.event.event_date ?? ''}
            session={sessionForModal}
            // The board only ever edits a session, so nothing here creates one
            sessions={editing?.kind === 'session' ? editing.event.sessions ?? [] : []}
          />
          <TaskEditModal
            open={editing?.kind === 'task'}
            onClose={closeEditor}
            event={editing?.kind === 'task' ? editing.event : null}
            task={editing?.kind === 'task' ? editing.task : null}
            departments={departmentList}
          />
        </Suspense>
      )}

      {/* Floor plans and other files open here, on top of the board */}
      <AttachmentViewer />
      </BoardInlineEditContext.Provider>
    </DisplayShell>
    {selectedDepartment && !focused && <DepartmentPrintSheet events={rawEventsQuery.data ?? []} department={selectedDepartment} campusName={campus ? CAMPUS_NAMES[campus] : t('display.boardTitle')} />}
    </>
  );
}
