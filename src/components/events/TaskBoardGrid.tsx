import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { CalendarDays, Check, Clock, EyeOff, GripVertical, Keyboard, Layers, Loader2, MapPin, Maximize2, Plus, Redo2, Undo2, User } from 'lucide-react';
import { ContextMenu, type ContextAction } from '../ui/ContextMenu';
import { JobSuggestionList } from './JobSuggestionList';
import { useJobHistory } from '../../hooks/useJobHistory';
import { useUnsavedText } from '../../hooks/useUnsavedText';
import { suggestJobs, type JobIndex } from '../../lib/jobSuggestions';
import { inverseGridEntry, type GridHistoryEntry } from '../../lib/gridHistory';
import { fullDropRows, planBlockMove } from '../../lib/boardMove.ts';
import { emptyCell, findJob, followBlock, jobsBetween, nextCell } from '../../lib/followSelection';
import { useLanguage } from '../../i18n';
import { useToast } from '../ui/Toast';
import { useAuth } from '../../contexts/AuthContext';
import { useTaskMutations, type TaskInput } from '../../hooks/useTasks';
import { departmentIcon, TASK_STATUS_DOTS } from '../../lib/constants';
import { sessionColor } from '../../lib/sessionColors';
import { TONE_CHIP, toneVars } from '../../lib/tone';
import { cn, combineDateTime, extractTime, formatDate, formatTime, randomId, readableTextColor, typingElsewhere } from '../../lib/utils';
import { parseClipboardTable, toClipboardTable } from '../../lib/grid';
import type { Department, EventSession, EventTask, TaskStatus } from '../../types';

/** One group of work: a session, or the work that belongs to the whole event. */
interface BoardGroup {
  key: string;
  session: EventSession | null;
  /** Tasks per department, in the order they are worked */
  columns: Map<string, EventTask[]>;
  /** New jobs still being saved, shown under the tasks of their department */
  coming: Map<string, NamedJob[]>;
  /** How many task rows this group needs, before the empty row for typing */
  rows: number;
}

/** Where a job sits: which department column, which session, and how far down. */
type Placement = { id: string; session_id: string | null; department_id: string; sort_order: number };

/**
 * A move changes none of the text, so the title based history cannot describe
 * it. Placement is kept as its own kind of entry rather than left out, because
 * a job dropped on the wrong department is exactly the mistake worth undoing.
 */
type BoardHistoryEntry = GridHistoryEntry<'title'> | { kind: 'placement'; patches: Placement[] };

type Cell = { group: string; dept: string; row: number };
/** A cell being typed in. It belongs to its job, not to its place in the sheet */
type Editing = Cell & { taskId: string | null; selection: ReturnType<typeof jobsBetween>; initial: string | null; version: number };
/** Text for one cell: a new title for the job in it, or a new job when it is empty */
type CellText = { dept: string; id: string | null; title: string };
type NamedJob = { id: string; title: string };
/**
 * Text on its way to the database. It shows in its cell at once and gives way to the sheet at the
 * next reload. `newIn` is the place of a job the sheet has not loaded yet.
 */
type WaitingText = NamedJob & { key: number; /** The reload count when it was saved */ savedAt: number | null; newIn: { group: string; dept: string } | null };

const sameCell = (a: Cell | null, b: Cell | null) => a?.group === b?.group && a?.dept === b?.dept && a?.row === b?.row;

type EditDirection = 'down' | 'stay' | 'left' | 'right' | 'fill';

interface TaskBoardGridProps {
  eventId: string;
  eventDate: string;
  tasks: EventTask[];
  departments: Department[];
  sessions: EventSession[];
  canEdit: boolean;
  /** Filters shared with the list layout, so switching keeps what is on screen */
  search: string;
  departmentFilter: string;
  sessionFilter: string;
  onOpenTask: (task: EventTask) => void;
  onEditTask: (task: EventTask) => void;
  onAddSession?: () => void;
  renderSessionTools?: (session: EventSession) => ReactNode;
  fullScreen?: boolean;
  onEscapeBlockedChange?: (blocked: boolean) => void;
  onSelectionChange?: (selected: boolean) => void;
  clearSelectionSignal?: number;
}

/**
 * The worksheet laid out the way the Events team has always written it on paper:
 * one column per department across the top, a band for the session underneath,
 * and every department's jobs for that session listed down its own column.
 *
 * A cell is a task, not a field. Typing in the empty cell at the foot of a column
 * creates the task; pasting a block of lines creates one task per line, which is
 * how a whole session gets moved across from a spreadsheet in one go.
 */
export function TaskBoardGrid({
  eventId, eventDate, tasks: savedTasks, departments, sessions, canEdit, search, departmentFilter, sessionFilter,
  onOpenTask, onEditTask, onAddSession, renderSessionTools, fullScreen = false, onEscapeBlockedChange,
  onSelectionChange, clearSelectionSignal
}: TaskBoardGridProps) {
  const { t, deptName, lang } = useLanguage();
  const { toast } = useToast();
  const { profile } = useAuth();
  const { createTasks, updateTasks, deleteTasks, restoreTasks, timesLoaded } = useTaskMutations(eventId);
  /** Each department's past jobs, suggested while a cell is typed in */
  const jobIndex = useJobHistory(canEdit);

  const containerRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLTableRowElement>(null);
  const [headerHeight, setHeaderHeight] = useState(0);
  const [helpOpen, setHelpOpen] = useState(false);
  const undoStack = useRef<BoardHistoryEntry[]>([]);
  const redoStack = useRef<BoardHistoryEntry[]>([]);
  const busyRef = useRef(false);
  const { notSaved, jobRemoved, jobHidden, sheetChanged } = useUnsavedText();
  /** The new job to put the cursor on, unless the cursor has been moved from where it was */
  const focusAfterCreate = useRef<{ id: string; from: Cell | null } | null>(null);
  /** The jobs this person took away, and the reload count by then. Their cell goes to the next job */
  const removal = useRef<{ ids: string[]; at: number } | null>(null);
  const [waiting, setWaiting] = useState<WaitingText[]>([]);
  /** The same list for a save, which does not wait for the sheet to be drawn again */
  const waitingNow = useRef(waiting);
  const textCount = useRef(0);
  const setTexts = (change: (list: WaitingText[]) => WaitingText[]) => {
    waitingNow.current = change(waitingNow.current);
    setWaiting(waitingNow.current);
  };
  /** Saves run one after another, in the order they were typed */
  const saves = useRef<Promise<unknown>>(Promise.resolve());
  /** The last place handed out in each column, for jobs typed faster than the sheet reloads */
  const lastOrder = useRef(new Map<string, number>());
  const scrollAfterMove = useRef(false);
  const [depth, setDepth] = useState({ undo: 0, redo: 0 });
  /** column key + group key + row, the cell the cursor is on */
  const [cursor, setCursor] = useState<{ group: string; dept: string; row: number } | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const editDraft = useRef<string | null>(null);
  const editVersion = useRef(0);
  const [context, setContext] = useState<{ x: number; y: number } | null>(null);
  /** The far corner of a dragged out selection, always inside the cursor's band */
  const [focus, setFocus] = useState<Cell | null>(null);
  const dragMode = useRef<'none' | 'select' | 'fill'>('none');
  const [fillTo, setFillTo] = useState<Cell | null>(null);
  /** The jobs being carried, the top-left of their block, and the cell of the job grabbed */
  const carrying = useRef<{ tasks: EventTask[]; origin: Cell; grab: Cell } | null>(null);
  const [dropAt, setDropAt] = useState<Cell | null>(null);

  const busy = createTasks.isPending || updateTasks.isPending || deleteTasks.isPending || restoreTasks.isPending;

  const columns = useMemo(
    () => departments.filter((dept) => !departmentFilter || dept.id === departmentFilter),
    [departments, departmentFilter]
  );

  /** The jobs with the titles just typed, and the new ones the sheet has not loaded yet */
  const { tasks, coming } = useMemo(() => {
    const titles = new Map(waiting.map(({ id, title }) => [id, title]));
    const here = new Set(savedTasks.map((task) => task.id));
    // Once each, also when it has been typed in again on the way
    const soon = new Map(waiting.flatMap(({ id, newIn }) => (newIn && !here.has(id) ? [[id, { ...newIn, id, title: titles.get(id) ?? '' }] as const] : [])));
    return {
      tasks: titles.size === 0 ? savedTasks : savedTasks.map((task) => (titles.has(task.id) ? { ...task, title: titles.get(task.id) ?? '' } : task)),
      coming: [...soon.values()]
    };
  }, [savedTasks, waiting]);

  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const measure = () => setHeaderHeight(header.getBoundingClientRect().height);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    return () => observer.disconnect();
  }, [columns.length]);

  useEffect(() => {
    onEscapeBlockedChange?.(!!editing || !!context || helpOpen);
    return () => onEscapeBlockedChange?.(false);
  }, [editing, context, helpOpen, onEscapeBlockedChange]);

  useEffect(() => {
    onSelectionChange?.(!!cursor || !!focus);
    return () => onSelectionChange?.(false);
  }, [cursor, focus, onSelectionChange]);

  useEffect(() => {
    setCursor(null);
    setFocus(null);
  }, [clearSelectionSignal]);

  useEffect(() => {
    if (!scrollAfterMove.current) return;
    scrollAfterMove.current = false;
    if (!cursor) return;
    const target = focus?.group === cursor.group ? focus : cursor;
    const cell = containerRef.current?.querySelector<HTMLElement>(
      `[data-board-cell="${target.group || 'general'}|${target.dept}|${target.row}"]`
    );
    const band = containerRef.current?.querySelector<HTMLElement>(`[data-board-band="${target.group || 'general'}"]`);
    if (cell) {
      cell.style.scrollMarginTop = `${headerHeight + (band?.getBoundingClientRect().height ?? 44)}px`;
      cell.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, [cursor, focus, headerHeight]);

  useEffect(() => {
    if (!helpOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); setHelpOpen(false); }
    };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [helpOpen]);

  const groups = useMemo<BoardGroup[]>(() => {
    const needle = search.trim().toLocaleLowerCase();
    // By the title the sheet was loaded with: a job just renamed keeps its row until the reload,
    // which takes the cursor along. Gone at once, it would leave the cursor on the job after the next
    const found = new Set(savedTasks.filter((task) =>
      !needle ||
      [task.title, task.assigned_staff, task.work_location, task.setup_location]
        .join(' ')
        .toLocaleLowerCase()
        .includes(needle)).map((task) => task.id));
    const ids = new Set(sessions.map((session) => session.id));
    const order = (a: EventTask, b: EventTask) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at);

    const build = (key: string, session: EventSession | null): BoardGroup => {
      const mine = tasks.filter((task) =>
        (session ? task.session_id === session.id : !task.session_id || !ids.has(task.session_id)) && found.has(task.id)
      );
      const perColumn = new Map<string, EventTask[]>();
      const comingHere = new Map<string, NamedJob[]>();
      let rows = 0;
      for (const dept of columns) {
        const list = mine.filter((task) => task.department_id === dept.id).sort(order);
        const soon = coming.filter((job) => job.group === key && job.dept === dept.id);
        perColumn.set(dept.id, list);
        comingHere.set(dept.id, soon);
        rows = Math.max(rows, list.length + soon.length);
      }
      return { key, session, columns: perColumn, coming: comingHere, rows };
    };

    const all: BoardGroup[] = [];
    if (sessionFilter === 'all' || sessionFilter === '') all.push(build('', null));
    for (const session of sessions) {
      if (sessionFilter !== 'all' && sessionFilter !== session.id) continue;
      all.push(build(session.id, session));
    }
    // The whole event group only earns a band once it has work, or when it is the only one
    return all.filter((group) => group.session || group.rows > 0 || all.length === 1);
  }, [savedTasks, tasks, coming, sessions, columns, search, sessionFilter]);

  const groupByKey = useMemo(() => new Map(groups.map((group) => [group.key, group])), [groups]);

  const taskAt = useCallback(
    (groupKey: string, deptId: string, row: number): EventTask | null =>
      groupByKey.get(groupKey)?.columns.get(deptId)?.[row] ?? null,
    [groupByKey]
  );

  /** What each cell holds, the jobs still being saved included */
  const places = useMemo(() => new Map(groups.map(({ key, rows, columns: jobs, coming: soon }) => [key, {
    rows,
    columns: new Map<string, NamedJob[]>([...jobs].map(([dept, list]) => [dept, [...list, ...(soon.get(dept) ?? [])]]))
  }])), [groups]);
  const jobAt = (groupKey: string, deptId: string, row: number): NamedJob | null =>
    places.get(groupKey)?.columns.get(deptId)?.[row] ?? null;

  // When the jobs are reloaded the selection goes with them, so what is typed or deleted next
  // hits the job that was picked, never one that slid into its place.
  const shown = useRef({ tasks: savedTasks, coming, places });
  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = { tasks: savedTasks, coming, places };
    const reloaded = before.tasks !== savedTasks;
    // A new job that could not be saved leaves the sheet without a reload, and the ones below it move up
    const left = before.coming.some(({ id }, index) => coming[index]?.id !== id);
    if (!reloaded && !left) return;
    // A reload that was under way before a save does not know about it yet
    const knows = (at: number | null) => at !== null && at < timesLoaded();
    const taken = removal.current;
    if (taken && knows(taken.at)) removal.current = null;
    if (waitingNow.current.some((text) => knows(text.savedAt))) setTexts((list) => list.filter((text) => !knows(text.savedAt)));
    if (!cursor) return;
    const next = followBlock(before.places, places, columns.map((dept) => dept.id), cursor, focus);
    const job = before.places.get(cursor.group)?.columns.get(cursor.dept)?.[cursor.row]?.id ?? '';
    // After one's own delete the next job, but after a new job that was not saved an empty cell: nobody picked the job below it
    if (taken?.ids.includes(job)) next.cursor ??= nextCell(before.places, places, cursor);
    else if (before.coming.some(({ id }) => id === job)) next.cursor ??= emptyCell(places, cursor);
    if (!sameCell(next.cursor, cursor)) setCursor(next.cursor);
    if (!sameCell(next.focus, focus)) setFocus(next.focus);
  }, [savedTasks, coming, places, columns, cursor, focus]);

  /** Where the cell being typed in is now, or null once its job is no longer on the sheet */
  const findEditingCell = ({ taskId, group, dept, row }: Editing): Cell | null =>
    taskId ? findJob(places, taskId) : emptyCell(places, { group, dept, row });
  const editingCell = editing ? findEditingCell(editing) : null;

  useEffect(() => {
    if (!editing || editingCell) return;
    const draft = editDraft.current ?? editing.initial;
    // For a new job it is the session that has gone
    const there = editing.taskId
      ? tasks.some((task) => task.id === editing.taskId)
      : !editing.group || sessions.some((session) => session.id === editing.group);
    if (there) jobHidden(draft);
    else jobRemoved(draft);
    setEditing(null);
  });

  // After a task is created, put the cursor on it so typing can carry on, unless the person
  // has already gone on to another cell or another field
  useEffect(() => {
    const target = focusAfterCreate.current;
    if (!target) return;
    for (const group of groups) {
      for (const dept of columns) {
        const row = (group.columns.get(dept.id) ?? []).findIndex((task) => task.id === target.id);
        if (row !== -1) {
          focusAfterCreate.current = null;
          if (editing || (cursor && cursor !== target.from) || typingElsewhere(containerRef.current)) return;
          scrollAfterMove.current = true;
          setCursor({ group: group.key, dept: dept.id, row });
          setFocus(null);
          containerRef.current?.focus();
          return;
        }
      }
    }
  }, [groups, columns, editing, cursor]);

  useEffect(() => { setCursor(null); setFocus(null); setEditing(null); setContext(null); }, [search, departmentFilter, sessionFilter]);

  // ---------- writing ----------

  const pushUndo = (entry: BoardHistoryEntry) => {
    redoStack.current = [];
    undoStack.current.push(entry);
    if (undoStack.current.length > 30) undoStack.current.shift();
    setDepth({ undo: undoStack.current.length, redo: 0 });
  };

  const nextSortOrder = (sessionId: string, departmentId: string) =>
    tasks
      .filter((task) => (task.session_id ?? '') === sessionId && task.department_id === departmentId)
      .reduce((max, task) => Math.max(max, task.sort_order), -1) + 1;

  /** Several jobs can be typed before the first one shows in the sheet, and they keep their order */
  const nextOrder = (sessionId: string, departmentId: string) => {
    const column = `${sessionId}|${departmentId}`;
    const order = Math.max(nextSortOrder(sessionId, departmentId), (lastOrder.current.get(column) ?? -1) + 1);
    lastOrder.current.set(column, order);
    return order;
  };

  const newTask = (groupKey: string, departmentId: string, title: string, sortOrder: number): TaskInput => {
    const date = sessions.find((session) => session.id === groupKey)?.session_date ?? eventDate;
    return {
      event_id: eventId,
      department_id: departmentId,
      session_id: groupKey || null,
      title,
      description: '',
      instructions: '',
      work_location: '',
      setup_location: '',
      assigned_staff: '',
      start_time: combineDateTime(date, null),
      completion_time: combineDateTime(date, null),
      priority: 'medium',
      status: 'not_started',
      notes: '',
      sort_order: sortOrder,
      created_by: profile?.id ?? null
    };
  };

  /** Put something behind the saves still running, so nothing typed or pasted meanwhile is dropped */
  const inTurn = <T,>(save: () => Promise<T>): Promise<T> => {
    const turn = saves.current.then(async () => {
      while (busyRef.current) await new Promise<void>((resolve) => { setTimeout(resolve, 25); });
      return save();
    });
    saves.current = turn.catch(() => undefined);
    return turn;
  };

  /**
   * Write titles into cells: the job in a cell gets a new title, and an empty cell gets a new job.
   * The text shows at once. The cells are named by their job, because the sheet can be reloaded
   * before their turn comes. `follow` puts the cursor on the last new job.
   */
  const saveCells = (group: string, cells: CellText[], follow = false) => {
    const from = cursor;
    const mine = new Set<number>();
    const texts = cells.map(({ dept, id, title }): WaitingText => {
      const key = (textCount.current += 1);
      mine.add(key);
      // A new job gets its id here, so it is the same job before and after it is saved
      return { key, id: id ?? randomId(), title, savedAt: null, newIn: savedTasks.some((task) => task.id === id) ? null : { group, dept } };
    });
    setTexts((list) => [...list, ...texts]);
    const markSaved = (jobs: Array<{ id: string }>) => {
      const done = new Set(jobs.map(({ id }) => id));
      const savedAt = timesLoaded();
      setTexts((list) => list.map((text) => (mine.has(text.key) && done.has(text.id) ? { ...text, savedAt } : text)));
    };
    return inTurn(async (): Promise<'saved' | 'failed' | 'gone'> => {
      const sheet = latest.current;
      // What the database holds by now, which the sheet may not have loaded yet
      const held = new Map(sheet.savedTasks.map((task) => [task.id, task.title]));
      for (const text of waitingNow.current) if (text.savedAt !== null) held.set(text.id, text.title);
      const turn = waitingNow.current.filter((text) => mine.has(text.key));
      const sessionGone = !!group && !sheet.sessions.some((session) => session.id === group);
      /** What is left to do. A cell typed in again since has its later text on the way, and that is the one that counts */
      const without = (reason: 'failed' | 'gone') => {
        const missing = turn.filter(({ id, key }) => !waitingNow.current.some((text) => text.id === id && text.key > key));
        if (missing.length === turn.length) {
          if (reason === 'failed') toast(t('common.errorGeneric'), 'error');
          return reason;
        }
        if (missing.length > 0) notSaved([...new Set(missing.map(({ title }) => title))].join(', '));
        return 'saved';
      };
      try {
        // A new job that could not be saved the first time is made by the text typed in it since
        if (turn.some(({ id, newIn }) => !held.has(id) && (!newIn || sessionGone))) return without('gone');
        const updates = turn.flatMap(({ id, title }) => (held.has(id) && held.get(id) !== title ? [{ id, title }] : []));
        const inserts = turn.flatMap(({ id, title, newIn }) =>
          (newIn && !held.has(id) ? [{ ...sheet.newTask(group, newIn.dept, title, sheet.nextOrder(group, newIn.dept)), id }] : []));
        busyRef.current = true;
        if (updates.length > 0) {
          await updateTasks.mutateAsync(updates);
          pushUndo({ kind: 'update', patches: updates.map(({ id }) => ({ id, values: { title: held.get(id) ?? '' } })) });
          markSaved(updates);
        }
        if (inserts.length > 0) {
          await createTasks.mutateAsync(inserts);
          pushUndo({ kind: 'create', ids: inserts.map(({ id }) => id) });
          markSaved(inserts);
          if (follow) focusAfterCreate.current = { id: inserts[inserts.length - 1].id, from };
        }
        return 'saved';
      } catch {
        return without('failed');
      } finally {
        busyRef.current = false;
        // Drawn at once, so a text that goes back into its cell finds the sheet as it is now
        flushSync(() => {
          // Anything not saved goes back to what the sheet says
          setTexts((list) => list.filter((text) => text.savedAt !== null || !mine.has(text.key)));
          // A new job that is being typed in again goes on, with its text, in the empty cell below the others
          const gone = turn.filter(({ id, newIn }) => newIn && !latest.current.savedTasks.some((task) => task.id === id)
            && !waitingNow.current.some((text) => text.id === id));
          setEditing((edit) => {
            const lost = edit && gone.find(({ id }) => id === edit.taskId);
            return lost ? {
              ...edit, taskId: null, initial: edit.initial ?? lost.title,
              selection: edit.selection.map((picked) => (picked.id === lost.id ? { ...picked, id: null } : picked))
            } : edit;
          });
        });
      }
    });
  };

  /** The jobs are gone from the database: so are their texts, and the cursor moves on */
  const markRemoved = (ids: string[]) => {
    removal.current = { ids: [...(removal.current?.ids ?? []), ...ids], at: timesLoaded() };
    setTexts((list) => list.filter((text) => !ids.includes(text.id)));
  };

  const removeJobs = async (ids: string[]) => {
    if (!canEdit || busyRef.current || ids.length === 0) return;
    busyRef.current = true;
    try {
      await deleteTasks.mutateAsync(ids);
      markRemoved(ids);
      pushUndo({ kind: 'delete', ids });
      toast(t('grid.deletedUndoHint'));
    } catch {
      toast(t('common.errorGeneric'), 'error');
    } finally {
      busyRef.current = false;
    }
  };
  const removeTasks = (list: EventTask[]) => removeJobs(list.map((task) => task.id));

  const duplicateTask = async (task: EventTask) => {
    if (!canEdit || busyRef.current) return;
    busyRef.current = true;
    try {
      const created = await createTasks.mutateAsync([
        {
          ...newTask(task.session_id ?? '', task.department_id, task.title, nextSortOrder(task.session_id ?? '', task.department_id)),
          description: task.description,
          instructions: task.instructions,
          work_location: task.work_location,
          setup_location: task.setup_location,
          assigned_staff: task.assigned_staff,
          start_time: task.start_time,
          completion_time: task.completion_time,
          priority: task.priority
        }
      ]);
      pushUndo({ kind: 'create', ids: created.map((item) => item.id) });
      if (created[0]) focusAfterCreate.current = { id: created[0].id, from: cursor };
      toast(`${t('grid.duplicated')} 1`);
    } catch {
      toast(t('common.errorGeneric'), 'error');
    } finally {
      busyRef.current = false;
    }
  };

  const toggleDone = async (task: EventTask) => {
    if (!canEdit || busyRef.current) return;
    busyRef.current = true;
    try {
      await updateTasks.mutateAsync([
        { id: task.id, status: task.status === 'completed' ? 'not_started' : 'completed' }
      ]);
    } catch {
      toast(t('common.errorGeneric'), 'error');
    } finally {
      busyRef.current = false;
    }
  };

  const travel = async (redo = false) => {
    if (!canEdit || busyRef.current) return;
    const from = redo ? redoStack : undoStack;
    const to = redo ? undoStack : redoStack;
    const entry = from.current[from.current.length - 1];
    if (!entry) return;
    busyRef.current = true;
    try {
      // Putting a job back where it was is its own kind of step
      if (entry.kind === 'placement') {
        const byId = new Map(tasks.map((task) => [task.id, task]));
        const back: Placement[] = entry.patches.map((patch) => {
          const task = byId.get(patch.id);
          if (!task) throw new Error('Task is no longer available');
          return {
            id: task.id,
            session_id: task.session_id ?? null,
            department_id: task.department_id,
            sort_order: task.sort_order
          };
        });
        await updateTasks.mutateAsync(entry.patches);
        from.current.pop();
        to.current.push({ kind: 'placement', patches: back });
        setDepth({ undo: undoStack.current.length, redo: redoStack.current.length });
        toast(redo ? (lang === 'th' ? 'ทำซ้ำแล้ว' : 'Redone') : t('grid.undone'));
        return;
      }
      const values = new Map(tasks.map((task) => [task.id, { title: task.title }]));
      const inverse = inverseGridEntry(entry, values);
      if (entry.kind === 'update') {
        const titles = entry.patches.map((patch) => ({ id: patch.id, title: patch.values.title ?? '' }));
        await updateTasks.mutateAsync(titles);
        setTexts((list) => [...list, ...titles.map((title) => ({ ...title, key: (textCount.current += 1), savedAt: timesLoaded(), newIn: null }))]);
      }
      if (entry.kind === 'create') {
        await deleteTasks.mutateAsync(entry.ids);
        markRemoved(entry.ids);
      }
      if (entry.kind === 'delete') {
        await restoreTasks.mutateAsync(entry.ids);
        if (entry.ids[0]) focusAfterCreate.current = { id: entry.ids[0], from: cursor };
      }
      from.current.pop();
      to.current.push(inverse);
      setDepth({ undo: undoStack.current.length, redo: redoStack.current.length });
      toast(redo ? (lang === 'th' ? 'ทำซ้ำแล้ว' : 'Redone') : t('grid.undone'));
    } catch {
      toast(t('common.errorGeneric'), 'error');
    } finally {
      busyRef.current = false;
    }
  };

  // ---------- moving around ----------

  const flatColumns = columns.map((dept) => dept.id);

  const move = (dRow: number, dCol: number, from = cursor) => {
    if (!from) {
      const first = groups[0];
      if (first && flatColumns[0]) setCursor({ group: first.key, dept: flatColumns[0], row: 0 });
      return;
    }
    const groupIndex = groups.findIndex((group) => group.key === from.group);
    const colIndex = flatColumns.indexOf(from.dept);
    if (groupIndex === -1 || colIndex === -1) return;
    if (dCol !== 0) {
      const next = Math.min(Math.max(colIndex + dCol, 0), flatColumns.length - 1);
      setCursor({ ...from, dept: flatColumns[next] });
      return;
    }
    const row = from.row + dRow;
    const limit = groups[groupIndex].rows; // the empty slot sits at index rows
    if (row >= 0 && row <= limit) {
      setCursor({ ...from, row });
      return;
    }
    // Step into the group above or below, landing on its nearest edge
    const nextGroup = groups[groupIndex + (dRow > 0 ? 1 : -1)];
    if (!nextGroup) return;
    setCursor({ group: nextGroup.key, dept: from.dept, row: dRow > 0 ? 0 : nextGroup.rows });
  };

  // ---------- selecting a block, filling it, carrying a job elsewhere ----------

  /**
   * The block the pointer has swept out. A selection never leaves its band:
   * the bands hold different sessions and different numbers of rows, so a
   * rectangle across two of them would mean nothing to read and nothing to fill.
   */
  const area = (() => {
    if (!cursor) return null;
    const far = focus && focus.group === cursor.group ? focus : cursor;
    const a = flatColumns.indexOf(cursor.dept);
    const b = flatColumns.indexOf(far.dept);
    if (a === -1 || b === -1) return null;
    return {
      group: cursor.group,
      top: Math.min(cursor.row, far.row),
      bottom: Math.max(cursor.row, far.row),
      left: Math.min(a, b),
      right: Math.max(a, b)
    };
  })();

  const inArea = (groupKey: string, deptId: string, row: number) => {
    if (!area || area.group !== groupKey) return false;
    const column = flatColumns.indexOf(deptId);
    return row >= area.top && row <= area.bottom && column >= area.left && column <= area.right;
  };

  /** The cells a Ctrl+Enter writes to: the selected block, or only the one being typed in */
  const cellsFor = (cell: Cell) => area && inArea(cell.group, cell.dept, cell.row)
    ? jobsBetween(places, flatColumns, { group: area.group, dept: flatColumns[area.left], row: area.top },
      { group: area.group, dept: flatColumns[area.right], row: area.bottom })
    : jobsBetween(places, flatColumns, cell, cell);

  const startEdit = (cell: Cell, initial: string | null = null) => {
    if (!canEdit) return;
    editDraft.current = null;
    setEditing({ ...cell, taskId: jobAt(cell.group, cell.dept, cell.row)?.id ?? null,
      selection: cellsFor(cell), initial, version: ++editVersion.current });
  };

  /** The way a fill is heading: whichever axis the pointer has travelled furthest. */
  const fillRect = (() => {
    if (!fillTo || !area || fillTo.group !== area.group) return null;
    const row = fillTo.row;
    const column = flatColumns.indexOf(fillTo.dept);
    if (column === -1) return null;
    const down = row - area.bottom;
    const right = column - area.right;
    if (down <= 0 && right <= 0) return null;
    if (right > down) return { top: area.top, bottom: area.bottom, left: area.right + 1, right: column };
    return { top: area.bottom + 1, bottom: row, left: area.left, right: area.right };
  })();

  const inFillPreview = (groupKey: string, deptId: string, row: number) => {
    if (!fillRect || !area || area.group !== groupKey) return false;
    const column = flatColumns.indexOf(deptId);
    return row >= fillRect.top && row <= fillRect.bottom && column >= fillRect.left && column <= fillRect.right;
  };

  /**
   * Write a title into each named cell, creating the job where the slot is
   * still empty. Everything goes in one round trip so a filled block either
   * lands or does not, rather than half landing.
   */
  const writeCells = async (entries: Array<{ dept: string; row: number; title: string }>, groupKey: string) => {
    if (!canEdit || entries.length === 0) return;
    const cells = entries.map(({ dept, row, title }) => ({ dept, id: jobAt(groupKey, dept, row)?.id ?? null, title }));
    if (await saveCells(groupKey, cells) === 'gone') sheetChanged();
  };

  /** Every job inside the selected block, read left to right then down. */
  const areaTasks = (): EventTask[] => {
    if (!area) return [];
    const found: EventTask[] = [];
    for (let row = area.top; row <= area.bottom; row += 1) {
      for (let column = area.left; column <= area.right; column += 1) {
        const task = taskAt(area.group, flatColumns[column] ?? '', row);
        if (task) found.push(task);
      }
    }
    return found;
  };

  const applyFill = async (to: Cell) => {
    if (!area || !fillRect || to.group !== area.group) return;
    const height = area.bottom - area.top + 1;
    const width = area.right - area.left + 1;
    const entries: Array<{ dept: string; row: number; title: string }> = [];
    for (let row = fillRect.top; row <= fillRect.bottom; row += 1) {
      for (let column = fillRect.left; column <= fillRect.right; column += 1) {
        const dept = flatColumns[column];
        if (!dept) continue;
        // The block repeats, so a pair of jobs fills as a pair over and over
        const fromRow = area.top + (((row - area.top) % height) + height) % height;
        const fromColumn = area.left + (((column - area.left) % width) + width) % width;
        const source = jobAt(area.group, flatColumns[fromColumn] ?? '', fromRow);
        if (!source || !source.title.trim()) continue;
        entries.push({ dept, row, title: source.title });
      }
    }
    if (entries.length === 0) return;
    await writeCells(entries, area.group);
  };

  /**
   * Carry a job to another department column or another session. The column it
   * lands in is renumbered so it sits exactly where it was dropped, and the
   * placement it came from is kept so the drop can be undone.
   */
  const carryOneTo = async (task: EventTask, target: Cell) => {
    if (!canEdit || busyRef.current) return;
    const column = groupByKey.get(target.group)?.columns.get(target.dept) ?? [];
    const without = column.filter((item) => item.id !== task.id);
    const at = Math.min(Math.max(target.row, 0), without.length);
    const ordered = [...without.slice(0, at), task, ...without.slice(at)];
    const patches: Array<{ id: string; sort_order: number; session_id?: string | null; department_id?: string }> = [];
    const undo: Placement[] = [];
    ordered.forEach((item, order) => {
      const moved = item.id === task.id;
      const placed = moved && (
        (task.session_id ?? '') !== target.group || task.department_id !== target.dept
      );
      if (item.sort_order === order && !placed) return;
      undo.push({
        id: item.id,
        session_id: item.session_id ?? null,
        department_id: item.department_id,
        sort_order: item.sort_order
      });
      patches.push({
        id: item.id,
        sort_order: order,
        ...(placed ? { session_id: target.group || null, department_id: target.dept } : {})
      });
    });
    if (patches.length === 0) return;
    busyRef.current = true;
    try {
      await updateTasks.mutateAsync(patches);
      pushUndo({ kind: 'placement', patches: undo });
      toast(t('grid.taskMoved'));
    } catch {
      toast(t('common.errorGeneric'), 'error');
    } finally {
      busyRef.current = false;
    }
  };

  /**
   * Carry a selected block of jobs, like moving a range in a spreadsheet: the
   * job under the pointer lands on the drop cell and the rest keep their place
   * around it. Letting go where it started changes nothing.
   */
  const carryTo = async (carried: NonNullable<typeof carrying.current>, target: Cell) => {
    if (!canEdit || busyRef.current) return;
    if (carried.tasks.length === 1) return carryOneTo(carried.tasks[0], target);
    const { origin, grab } = carried;
    if (grab.group === target.group && grab.dept === target.dept && grab.row === target.row) return;
    // The block's top row goes this far above the drop row
    const topRow = Math.max(0, target.row - (grab.row - origin.row));

    // Renumber whole columns, including jobs hidden by the search filter.
    const sessionIds = new Set(sessions.map((session) => session.id));
    const moveGroups = groups.map((group) => ({
      key: group.key,
      columns: new Map(columns.map((dept) => [dept.id, tasks.filter((task) =>
        task.department_id === dept.id && (group.session
          ? task.session_id === group.key
          : !task.session_id || !sessionIds.has(task.session_id))
      ).sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at))]))
    }));
    const destination = moveGroups.find((group) => group.key === target.group);
    const carriedIds = carried.tasks.map((task) => task.id);
    // A search can hide jobs: the drop row and the carried jobs' order are read as shown
    const rows = fullDropRows({
      full: destination?.columns ?? new Map(),
      visible: groupByKey.get(target.group)?.columns ?? new Map(),
      carried: carriedIds,
      row: topRow
    });
    const shownFrom = groupByKey.get(origin.group);
    const shownRows = new Map(carried.tasks.map((task) => [
      task.id,
      shownFrom?.columns.get(task.department_id)?.findIndex((item) => item.id === task.id) ?? 0
    ]));
    const { patches, undo } = planBlockMove({
      columns: flatColumns, groups: moveGroups,
      carried: { ids: carriedIds, anchor: flatColumns.indexOf(grab.dept), rows: shownRows },
      target: { ...target, row: topRow, rows }
    });
    if (patches.length === 0) return;

    busyRef.current = true;
    try {
      await updateTasks.mutateAsync(patches);
      pushUndo({ kind: 'placement', patches: undo });
      toast(lang === 'th' ? `ย้าย ${carriedIds.length} งานแล้ว` : `Moved ${carriedIds.length} jobs`);
    } catch {
      toast(t('common.errorGeneric'), 'error');
    } finally {
      busyRef.current = false;
    }
  };

  // A drag that ends anywhere, including outside the table, still settles
  useEffect(() => {
    const stop = () => {
      if (dragMode.current === 'fill' && fillTo) void applyFill(fillTo);
      dragMode.current = 'none';
      setFillTo(null);
    };
    document.addEventListener('mouseup', stop);
    return () => document.removeEventListener('mouseup', stop);
  });

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (editing || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229 || context || helpOpen) return;
    if (event.key === 'Escape' && document.querySelector('[role="dialog"], [role="menu"]')) return;
    const mod = event.ctrlKey || event.metaKey;
    const key = event.key;
    if (mod && key.toLowerCase() === 'z') { event.preventDefault(); void travel(event.shiftKey); return; }
    if (mod && key.toLowerCase() === 'y') { event.preventDefault(); void travel(true); return; }
    if (mod && key.toLowerCase() === 'a') {
      event.preventDefault();
      const group = groupByKey.get(cursor?.group ?? '') ?? groups[0];
      if (group && flatColumns.length > 0) {
        scrollAfterMove.current = true;
        setCursor({ group: group.key, dept: flatColumns[0], row: 0 });
        setFocus({ group: group.key, dept: flatColumns[flatColumns.length - 1], row: Math.max(0, group.rows - 1) });
      }
      return;
    }
    if (mod && key.toLowerCase() === 'd') {
      event.preventDefault();
      if (!area) return;
      const single = area.top === area.bottom && area.left === area.right;
      const sourceRow = single ? area.top - 1 : area.top;
      if (sourceRow < 0) return;
      const entries: Array<{ dept: string; row: number; title: string }> = [];
      for (let row = single ? area.top : area.top + 1; row <= area.bottom; row += 1) {
        for (let column = area.left; column <= area.right; column += 1) {
          const dept = flatColumns[column];
          const title = jobAt(area.group, dept, sourceRow)?.title ?? '';
          // An empty source cell fills nothing, so no blank jobs appear and no titles are wiped
          if (!title.trim()) continue;
          entries.push({ dept, row, title });
        }
      }
      void writeCells(entries, area.group);
      return;
    }
    if (key === 'Home' || key === 'End' || key === 'PageDown' || key === 'PageUp' || (mod && key.startsWith('Arrow'))) {
      event.preventDefault();
      const from = event.shiftKey && cursor && focus?.group === cursor.group ? focus : cursor;
      const groupIndex = Math.max(0, groups.findIndex((group) => group.key === from?.group));
      const group = groups[groupIndex];
      if (!group || !flatColumns.length) return;
      let target: Cell = from ?? { group: group.key, dept: flatColumns[0], row: 0 };
      if (key === 'Home' || key === 'End') {
        const last = key === 'End';
        const edgeGroup = mod ? groups[last ? groups.length - 1 : 0] : group;
        target = { group: edgeGroup.key, dept: flatColumns[last ? flatColumns.length - 1 : 0], row: mod ? (last ? edgeGroup.rows : 0) : target.row };
      } else if (key === 'PageDown' || key === 'PageUp') {
        const next = groups[groupIndex + (key === 'PageDown' ? 1 : -1)];
        if (next) target = { ...target, group: next.key, row: 0 };
      } else if (key === 'ArrowLeft' || key === 'ArrowRight') {
        target = { ...target, dept: flatColumns[key === 'ArrowRight' ? flatColumns.length - 1 : 0] };
      } else {
        const down = key === 'ArrowDown';
        const edge = down ? Math.max(0, (group.columns.get(target.dept)?.length ?? 0) - 1) : 0;
        const next = groups[groupIndex + (down ? 1 : -1)];
        if (target.row === edge && next && !event.shiftKey) target = { ...target, group: next.key, row: down ? 0 : next.rows };
        else target = { ...target, row: edge };
      }
      if (event.shiftKey && cursor) {
        // A block always stays inside its original session band.
        if (target.group === cursor.group) { scrollAfterMove.current = true; setFocus(target); }
      } else { scrollAfterMove.current = true; setFocus(null); setCursor(target); }
      return;
    }
    if (mod) return;
    if (event.shiftKey && cursor && (key === 'ArrowDown' || key === 'ArrowUp' || key === 'ArrowLeft' || key === 'ArrowRight')) {
      event.preventDefault();
      scrollAfterMove.current = true;
      const from = focus && focus.group === cursor.group ? focus : cursor;
      const column = flatColumns.indexOf(from.dept);
      const limit = groups.find((group) => group.key === cursor.group)?.rows ?? 0;
      if (key === 'ArrowDown' || key === 'ArrowUp') {
        const row = Math.min(Math.max(from.row + (key === 'ArrowDown' ? 1 : -1), 0), limit);
        setFocus({ group: cursor.group, dept: from.dept, row });
      } else {
        const next = Math.min(Math.max(column + (key === 'ArrowRight' ? 1 : -1), 0), flatColumns.length - 1);
        setFocus({ group: cursor.group, dept: flatColumns[next], row: from.row });
      }
      return;
    }
    if (key === 'ArrowDown') { event.preventDefault(); scrollAfterMove.current = true; setFocus(null); move(1, 0); return; }
    if (key === 'ArrowUp') { event.preventDefault(); scrollAfterMove.current = true; setFocus(null); move(-1, 0); return; }
    if (key === 'ArrowLeft') { event.preventDefault(); scrollAfterMove.current = true; setFocus(null); move(0, -1); return; }
    if (key === 'ArrowRight' || key === 'Tab') { event.preventDefault(); scrollAfterMove.current = true; setFocus(null); move(0, event.shiftKey && key === 'Tab' ? -1 : 1); return; }
    if (key === 'Escape') { if (cursor) event.preventDefault(); setCursor(null); setFocus(null); return; }
    if ((key === 'Enter' || key === 'F2') && cursor && canEdit) {
      event.preventDefault();
      startEdit(cursor);
      return;
    }
    if ((key === 'Delete' || key === 'Backspace') && cursor && canEdit) {
      event.preventDefault();
      const picked = areaTasks();
      void removeTasks(picked);
      return;
    }
    if (canEdit && cursor && key.length === 1 && !event.altKey) {
      event.preventDefault();
      startEdit(cursor, key);
    }
  };

  const onPaste = (event: React.ClipboardEvent) => {
    if (editing || !canEdit || !cursor) return;
    const text = event.clipboardData.getData('text/plain');
    if (!text) return;
    event.preventDefault();
    const table = parseClipboardTable(text);
    const colIndex = flatColumns.indexOf(cursor.dept);
    // A block of columns lands across the departments to the right, one column each
    const width = Math.max(...table.map((row) => row.length));
    const cells = flatColumns.slice(colIndex, colIndex + width).flatMap((dept, c) =>
      table.map((row) => (row[c] ?? '').trim()).filter(Boolean)
        .map((title, offset) => ({ dept, id: jobAt(cursor.group, dept, cursor.row + offset)?.id ?? null, title })));
    if (cells.length === 0) return;
    void saveCells(cursor.group, cells, width === 1)
      .then((result) => { if (result === 'gone') sheetChanged(); });
  };

  const onCopy = (event: React.ClipboardEvent) => {
    if (editing || !area) return;
    // A block copies as a block, so it can go straight into a spreadsheet
    const table: string[][] = [];
    for (let row = area.top; row <= area.bottom; row += 1) {
      const line: string[] = [];
      for (let column = area.left; column <= area.right; column += 1) {
        line.push(jobAt(area.group, flatColumns[column] ?? '', row)?.title ?? '');
      }
      table.push(line);
    }
    if (table.every((line) => line.every((value) => !value))) return;
    event.preventDefault();
    event.clipboardData.setData('text/plain', toClipboardTable(table));
  };

  /** The sheet as it is now, for a save whose turn comes after a reload */
  const latest = useRef({ savedTasks, sessions, editing, findEditingCell, cellsFor, inArea, newTask, nextOrder, removeJobs });
  latest.current = { savedTasks, sessions, editing, findEditingCell, cellsFor, inArea, newTask, nextOrder, removeJobs };

  /** Text that was not saved goes back into its cell, or into a message once the person has moved on */
  const giveBack = (edit: Editing, raw: string) => {
    const sheet = latest.current;
    const cell = sheet.findEditingCell(edit);
    if (!cell || (sheet.editing && sheet.editing !== edit) || typingElsewhere(containerRef.current)) {
      notSaved(raw);
      return;
    }
    // Drawn at once: a key pressed before the next drawing would start a new text in place of this one
    flushSync(() => {
      if (!sheet.inArea(cell.group, cell.dept, cell.row)) { setCursor(cell); setFocus(null); }
      editDraft.current = raw;
      setEditing({ ...edit, selection: sheet.cellsFor(cell), initial: raw, version: ++editVersion.current });
    });
  };

  const commitEdit = (raw: string, after: EditDirection) => {
    const edit = editing;
    const cell = editingCell;
    setEditing(null);
    containerRef.current?.focus();
    if (!edit || !cell) return;
    const title = raw.trim();
    const fill = after === 'fill';
    const targets = fill ? cellsFor(cell) : [{ dept: cell.dept, id: edit.taskId }];
    if (fill && JSON.stringify(targets) !== JSON.stringify(edit.selection)) {
      sheetChanged();
      giveBack(edit, raw);
      return;
    }
    // The next cell can be typed in at once, while this one is still being saved
    if (after === 'left' || after === 'right' || (after === 'down' && title)) {
      setFocus(null);
      scrollAfterMove.current = true;
      if (after !== 'down') move(0, after === 'right' ? 1 : -1, cell);
      else if (edit.taskId) move(1, 0, cell);
      else setCursor({ ...cell, row: (places.get(cell.group)?.columns.get(cell.dept)?.length ?? 0) + 1 });
    }
    if (!title) {
      // Emptying a cell takes the job off the sheet, the way a spreadsheet would.
      // Ctrl+Enter with nothing typed leaves the selected jobs as they are
      const emptied = fill ? null : edit.taskId;
      if (emptied) void inTurn(() => latest.current.removeJobs([emptied]));
      return;
    }
    if (!fill && edit.taskId && jobAt(cell.group, cell.dept, cell.row)?.title === title) return;
    const isNew = !!edit.taskId && !savedTasks.some((task) => task.id === edit.taskId);
    void saveCells(cell.group, targets.map((target) => ({ ...target, title })), after === 'stay')
      .then((result) => {
        if (result === 'saved') return;
        if (result === 'gone' && !latest.current.findEditingCell(edit)) { jobRemoved(raw); return; }
        if (result === 'gone') sheetChanged();
        // A new job that could not be saved is typed in again as a new one
        giveBack(isNew && !latest.current.findEditingCell(edit) ? { ...edit, taskId: null } : edit, raw);
      });
  };

  const cursorTask = cursor ? taskAt(cursor.group, cursor.dept, cursor.row) : null;
  const text = (th: string, en: string) => (lang === 'th' ? th : en);
  const contextActions: ContextAction[] = [
    { label: text('รายละเอียดงาน', 'Task details'), disabled: !cursorTask, onSelect: () => cursorTask && onOpenTask(cursorTask) },
    { label: t('grid.openFullForm'), disabled: !cursorTask || !canEdit, onSelect: () => cursorTask && onEditTask(cursorTask) },
    { label: text('แก้ไขข้อความ', 'Edit text'), shortcut: 'F2', divider: true, disabled: !cursor || !canEdit, onSelect: () => cursor && startEdit(cursor) },
    { label: text('ทำสำเนา', 'Duplicate'), disabled: !cursorTask || !canEdit, onSelect: () => cursorTask && void duplicateTask(cursorTask) },
    { label: cursorTask?.status === 'completed' ? text('ยกเลิกเสร็จแล้ว', 'Mark not started') : text('ทำเครื่องหมายว่าเสร็จ', 'Mark completed'), disabled: !cursorTask || !canEdit, onSelect: () => cursorTask && void toggleDone(cursorTask) },
    { label: text('ลบงานนี้', 'Delete task'), shortcut: 'Delete', danger: true, disabled: !cursorTask || !canEdit, onSelect: () => cursorTask && void removeTasks([cursorTask]) },
    { label: t('grid.undo'), shortcut: 'Ctrl+Z', divider: true, disabled: !depth.undo || !canEdit, onSelect: () => void travel() },
    { label: text('ทำซ้ำอีกครั้ง', 'Redo'), shortcut: 'Ctrl+Y', disabled: !depth.redo || !canEdit, onSelect: () => void travel(true) }
  ];

  const toolbarButton =
    'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-navy-700 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800';

  if (columns.length === 0) {
    return <p className="px-4 py-8 text-center text-sm italic text-slate-500 dark:text-slate-400">{t('tasks.noTasks')}</p>;
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 p-2 dark:border-slate-800">
        {canEdit && onAddSession && (
          <button type="button" className={toolbarButton} onClick={onAddSession} disabled={busy}>
            <Layers className="h-3.5 w-3.5" /> {t('grid.addSession')}
          </button>
        )}
        {canEdit && (
          <>
            <button type="button" className={toolbarButton} disabled={!depth.undo || busy} onClick={() => void travel()}>
              <Undo2 className="h-3.5 w-3.5" /> {t('grid.undo')}
            </button>
            <button type="button" className={toolbarButton} disabled={!depth.redo || busy} onClick={() => void travel(true)}>
              <Redo2 className="h-3.5 w-3.5" /> {text('ทำซ้ำอีกครั้ง', 'Redo')}
            </button>
          </>
        )}
        <div className="relative">
          {helpOpen && <div className="fixed inset-0 z-20" onClick={() => setHelpOpen(false)} />}
          <button type="button" aria-expanded={helpOpen} className={cn(toolbarButton, helpOpen && 'relative z-30')} onClick={() => setHelpOpen((open) => !open)}>
            <Keyboard className="h-3.5 w-3.5" /> {t('grid.shortcuts')}
          </button>
          {helpOpen && (
            <div className="absolute left-0 z-30 mt-1 max-h-[60vh] w-80 max-w-[85vw] space-y-1 overflow-auto rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-600 shadow-xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
              <p className="font-semibold text-slate-800 dark:text-slate-100">{t('grid.shortcuts')}</p>
              <p>Enter / F2: {text('แก้ไขเซลล์', 'Edit cell')}</p>
              <p>Enter: {text('บันทึกและลงแถวถัดไป เพิ่มงานต่อได้ทันที', 'Save and move down; keep adding jobs')}</p>
              <p>Shift+Enter: {text('ขึ้นบรรทัดใหม่ในข้อความ', 'New line within a job')}</p>
              <p>Tab / Shift+Tab: {text('บันทึกและไปแผนกถัดไป / ก่อนหน้า', 'Save and move to next / previous department')}</p>
              <p>Ctrl+Enter: {text('ใส่ข้อความในทุกเซลล์ที่เลือก', 'Fill selected cells with typed text')}</p>
              <p>Ctrl+D: {text('เติมลงล่างจากแถวบนสุด หรือเซลล์ด้านบน', 'Fill down from the top row or cell above')}</p>
              <p>Ctrl+A: {text('เลือกทุกงานในช่วงกิจกรรมนี้', 'Select all job rows in this session band')}</p>
              <p>Home / End: {text('แผนกแรก / สุดท้าย', 'First / last department')}</p>
              <p>Ctrl+Home / End: {text('ต้น / ท้ายตาราง', 'First / last cell in the worksheet')}</p>
              <p>Ctrl+↑ / ↓: {text('งานแรก / สุดท้าย แล้วไปช่วงกิจกรรมก่อนหน้า / ถัดไป', 'First / last job, then previous / next session band')}</p>
              <p>Ctrl+← / →: {text('แผนกแรก / สุดท้าย', 'First / last department')}</p>
              <p>Shift+{text('ลูกศร', 'Arrow')} / Ctrl+Shift+{text('ลูกศร', 'Arrow')}: {text('ขยายการเลือกภายในช่วงกิจกรรม', 'Extend selection within the session band')}</p>
              <p>PageUp / PageDown: {text('ช่วงกิจกรรมก่อนหน้า / ถัดไป', 'Previous / next session band')}</p>
              <p>Ctrl+C / V / X: {text('คัดลอก / วาง / ตัด', 'Copy / paste / cut')}</p>
              <p>Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y: {text('ย้อนกลับ / ทำซ้ำ', 'Undo / redo')}</p>
              <p>Escape: {text('ยกเลิกการแก้ไขหรือล้างการเลือก', 'Cancel editing or clear selection')}</p>
              <p>{text('บน Mac ใช้ Cmd แทน Ctrl', 'On Mac, use Cmd instead of Ctrl')}</p>
            </div>
          )}
        </div>
        <span className="ml-auto flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
          {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          <span className="max-md:hidden">{t('grid.boardHint')}</span>
        </span>
      </div>

      <div
        ref={containerRef}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPaste={onPaste}
        onCopy={onCopy}
        aria-label={t('grid.boardLayout')}
        data-grid-scroll
        className={cn('overflow-auto outline-none', fullScreen ? 'min-h-0 flex-1' : 'max-h-[calc(100vh-12rem)]')}
      >
        <table className="w-full min-w-[720px] select-none border-separate border-spacing-0 text-[13px]">
          <colgroup>
            {columns.map((dept) => (
              <col key={dept.id} style={{ width: `${100 / columns.length}%` }} />
            ))}
          </colgroup>
          <thead>
            <tr ref={headerRef}>
              {columns.map((dept) => {
                const Icon = departmentIcon(dept.icon);
                return (
                  <th
                    key={dept.id}
                    scope="col"
                    className="sticky top-0 z-20 border-b-2 border-r border-white/20 px-3 py-2.5 text-center text-sm font-extrabold"
                    style={{ backgroundColor: dept.color, color: readableTextColor(dept.color) }}
                  >
                    <span className="inline-flex items-center justify-center gap-2">
                      <Icon className="h-4 w-4 shrink-0" /> {deptName(dept)}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => {
              const color = group.session ? sessionColor(sessions, group.session.id) : '#64748b';
              const session = group.session;
              const done = [...group.columns.values()].flat().filter((task) => task.status === 'completed').length;
              const total = [...group.columns.values()].flat().length;
              return (
                <Fragment key={group.key || 'general'}>
                  <tr>
                    <td
                      colSpan={columns.length}
                      data-board-band={group.key || 'general'}
                      className={cn('sticky z-10 border-b border-t border-slate-200 px-3 py-2 dark:border-slate-700', TONE_CHIP)}
                      style={{ ...toneVars(color), top: headerHeight, borderLeft: `5px solid ${color}` } as CSSProperties}
                    >
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-left">
                        <span className="text-sm font-extrabold dark:text-white">
                          {session ? session.title || formatDate(session.session_date, lang, 'EEEE d MMMM') : t('sessions.generalTasks')}
                        </span>
                        {session && (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold opacity-80 dark:opacity-100">
                            <CalendarDays className="h-3.5 w-3.5" /> {formatDate(session.session_date, lang)}
                          </span>
                        )}
                        {session?.location && (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold opacity-80 dark:opacity-100">
                            <MapPin className="h-3.5 w-3.5" /> {session.location}
                          </span>
                        )}
                        {session?.start_time && (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums opacity-80 dark:opacity-100">
                            <Clock className="h-3.5 w-3.5" /> {formatTime(session.start_time, lang)}
                            {session.end_time && <> - {formatTime(session.end_time, lang)}</>}
                          </span>
                        )}
                        {session?.time_note && <span className="text-xs font-semibold opacity-80 dark:opacity-100">{session.time_note}</span>}
                        {session?.is_hidden && (
                          <span
                            title={t('sessions.hiddenHint')}
                            className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-1.5 py-0.5 text-[0.65rem] font-extrabold text-amber-800"
                          >
                            <EyeOff className="h-3 w-3" /> {t('sessions.hiddenOnBoard')}
                          </span>
                        )}
                        {total > 0 && (
                          <span className="rounded-full bg-white/70 px-2 py-0.5 text-xs font-extrabold tabular-nums dark:bg-white/10">
                            {done}/{total}
                          </span>
                        )}
                        {canEdit && session && renderSessionTools && (
                          <div className="ml-auto" onMouseDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
                            {renderSessionTools(session)}
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>

                  {Array.from({ length: group.rows + (canEdit ? 1 : 0) }, (_, row) => (
                    <tr key={`${group.key}-${row}`}>
                      {columns.map((dept) => {
                        const task = group.columns.get(dept.id)?.[row] ?? null;
                        const job = task ?? jobAt(group.key, dept.id, row);
                        const isEditing =
                          editingCell?.group === group.key && editingCell.dept === dept.id && editingCell.row === row;
                        const here = editing ? isEditing :
                          cursor?.group === group.key && cursor.dept === dept.id && cursor.row === row;
                        const completed = task?.status === 'completed';
                        const picked = inArea(group.key, dept.id, row);
                        const filling = inFillPreview(group.key, dept.id, row);
                        const isDropTarget =
                          !!dropAt && dropAt.group === group.key && dropAt.dept === dept.id && dropAt.row === row;
                        const isFillCorner =
                          !!area && area.group === group.key && row === area.bottom
                          && flatColumns.indexOf(dept.id) === area.right;
                        return (
                          <td
                            key={dept.id}
                            data-board-cell={`${group.key || 'general'}|${dept.id}|${row}`}
                            style={{ scrollMarginTop: headerHeight + 44 }}
                            onMouseDown={(event) => {
                              scrollAfterMove.current = false;
                              if (isEditing || event.button !== 0) return;
                              containerRef.current?.focus();
                              dragMode.current = 'select';
                              if (event.shiftKey && cursor?.group === group.key) {
                                setFocus({ group: group.key, dept: dept.id, row });
                              } else {
                                setCursor({ group: group.key, dept: dept.id, row });
                                setFocus(null);
                              }
                            }}
                            onMouseEnter={() => {
                              if (dragMode.current === 'select' && cursor?.group === group.key) {
                                scrollAfterMove.current = false;
                                setFocus({ group: group.key, dept: dept.id, row });
                              }
                              if (dragMode.current === 'fill') setFillTo({ group: group.key, dept: dept.id, row });
                            }}
                            onDragOver={(event) => {
                              if (!canEdit || !carrying.current) return;
                              event.preventDefault();
                              event.dataTransfer.dropEffect = 'move';
                              if (!isDropTarget) setDropAt({ group: group.key, dept: dept.id, row });
                            }}
                            onDragLeave={() => { if (isDropTarget) setDropAt(null); }}
                            onDrop={(event) => {
                              if (!canEdit) return;
                              event.preventDefault();
                              const moved = carrying.current;
                              carrying.current = null;
                              setDropAt(null);
                              if (moved) void carryTo(moved, { group: group.key, dept: dept.id, row });
                            }}
                            onDoubleClick={() => canEdit && startEdit({ group: group.key, dept: dept.id, row })}
                            onContextMenu={(event) => {
                              scrollAfterMove.current = false;
                              if (isEditing) return;
                              event.preventDefault();
                              setCursor({ group: group.key, dept: dept.id, row });
                              setContext({ x: event.clientX, y: event.clientY });
                            }}
                            className={cn(
                              'group/cell relative border-b border-r border-slate-100 p-0 align-top dark:border-slate-800',
                              here && 'outline outline-2 -outline-offset-2 outline-navy-600 dark:outline-gold-400',
                              completed && 'bg-emerald-50/60 dark:bg-emerald-950/20',
                              picked && !here && 'bg-navy-100/70 dark:bg-navy-800/50',
                              filling && 'bg-gold-100/70 dark:bg-gold-900/30',
                              isDropTarget && 'outline-dashed outline-2 -outline-offset-2 outline-navy-500 dark:outline-gold-300'
                            )}
                          >
                            {isEditing ? (
                              <BoardCellEditor
                                key={editing?.version ?? 0}
                                value={job?.title ?? ''}
                                initial={editDraft.current ?? editing?.initial ?? null}
                                onChange={(draft) => { editDraft.current = draft; }}
                                jobIndex={jobIndex}
                                departmentId={dept.id}
                                onCommit={commitEdit}
                                onCancel={() => { setEditing(null); containerRef.current?.focus(); }}
                              />
                            ) : task ? (
                              <div className="flex min-h-[38px] gap-1.5 px-2 py-1.5">
                                {canEdit && (
                                  <span
                                    data-board-grip="true"
                                    title={t('grid.dragToMove')}
                                    draggable={!busy}
                                    onMouseDown={(event) => {
                                      scrollAfterMove.current = false;
                                      if (event.button !== 0) return;
                                      event.stopPropagation();
                                      dragMode.current = 'none';
                                      containerRef.current?.focus({ preventScroll: true });
                                      // Keep the block intact until dragstart can snapshot it.
                                      if (!picked || areaTasks().length <= 1) {
                                        setCursor({ group: group.key, dept: dept.id, row });
                                        setFocus(null);
                                      }
                                    }}
                                    onDragStart={(event) => {
                                      // A carry is not a sweep, so the selection stops following the pointer
                                      dragMode.current = 'none';
                                      scrollAfterMove.current = false;
                                      const selected = picked ? areaTasks() : [];
                                      const carried = selected.length > 1 ? selected : [task];
                                      const grab = { group: group.key, dept: dept.id, row };
                                      carrying.current = {
                                        tasks: carried,
                                        origin: carried.length > 1 && area
                                          ? { group: area.group, dept: flatColumns[area.left], row: area.top }
                                          : grab,
                                        grab
                                      };
                                      event.dataTransfer.effectAllowed = 'move';
                                      event.dataTransfer.setData('text/plain', carried.length > 1
                                        ? (lang === 'th' ? `${carried.length} งาน` : `${carried.length} jobs`)
                                        : task.title);
                                    }}
                                    onDragEnd={() => { carrying.current = null; setDropAt(null); }}
                                    className="mt-0.5 flex h-4 w-3 shrink-0 cursor-grab items-center justify-center text-slate-300 opacity-0 transition-opacity active:cursor-grabbing group-hover/cell:opacity-100 dark:text-slate-600"
                                  >
                                    <GripVertical className="h-3.5 w-3.5" />
                                  </span>
                                )}
                                <button
                                  type="button"
                                  disabled={!canEdit}
                                  onClick={(event) => { event.stopPropagation(); void toggleDone(task); }}
                                  title={t('display.tapToComplete')}
                                  aria-label={t('display.tapToComplete')}
                                  aria-pressed={completed}
                                  className={cn(
                                    'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border-2 transition-colors',
                                    completed
                                      ? 'border-emerald-500 bg-emerald-500 text-white'
                                      : 'border-slate-300 hover:border-emerald-400 dark:border-slate-600'
                                  )}
                                  style={!completed ? { borderColor: TASK_STATUS_DOTS[task.status as TaskStatus] } : undefined}
                                >
                                  {completed && <Check className="h-3 w-3 animate-tick-pop" strokeWidth={3} />}
                                </button>
                                <span className="min-w-0 flex-1">
                                  <span
                                    className={cn(
                                      'block whitespace-pre-wrap break-words leading-snug',
                                      completed && 'text-slate-500 dark:text-slate-400 line-through'
                                    )}
                                  >
                                    {task.title || <span className="italic text-slate-300">{t('tasks.taskTitle')}</span>}
                                  </span>
                                  {/* Who ticked it on the display board */}
                                  {completed && task.completed_by && (
                                    <span className="mt-0.5 block text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                      ✓ {task.completed_by}
                                    </span>
                                  )}
                                  {(task.assigned_staff || task.start_time) && (
                                    <span className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                      {task.assigned_staff && (
                                        <span className="inline-flex items-center gap-1">
                                          <User className="h-3 w-3" /> {task.assigned_staff}
                                        </span>
                                      )}
                                      {task.start_time && (
                                        <span className="inline-flex items-center gap-1 tabular-nums">
                                          <Clock className="h-3 w-3" /> {extractTime(task.start_time)}
                                          {task.completion_time && <> - {extractTime(task.completion_time)}</>}
                                        </span>
                                      )}
                                    </span>
                                  )}
                                </span>
                                <button
                                  type="button"
                                  onClick={(event) => { event.stopPropagation(); canEdit ? onEditTask(task) : onOpenTask(task); }}
                                  title={canEdit ? t('grid.openFullForm') : t('tasks.taskDetails')}
                                  aria-label={canEdit ? t('grid.openFullForm') : t('tasks.taskDetails')}
                                  className="mt-0.5 h-5 shrink-0 rounded text-slate-400 opacity-0 transition-opacity hover:text-navy-700 focus:opacity-100 group-hover/cell:opacity-100 dark:hover:text-gold-300 [@media(hover:none)]:opacity-100"
                                >
                                  <Maximize2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ) : job ? (
                              <div className="flex min-h-[38px] gap-1.5 px-2 py-1.5">
                                <span className="w-3 shrink-0" />
                                {/* The tick box takes this place once the job is saved */}
                                <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-slate-400" aria-hidden="true" />
                                <span className="min-w-0 flex-1 whitespace-pre-wrap break-words leading-snug">{job.title}</span>
                              </div>
                            ) : (
                              <div
                                className={cn(
                                  'flex min-h-[38px] items-center gap-1.5 px-2.5 py-1.5 text-[11px] text-slate-300 transition-opacity',
                                  here ? 'opacity-100' : 'opacity-0 group-hover/cell:opacity-100'
                                )}
                              >
                                {canEdit && <><Plus className="h-3 w-3" /> {t('grid.typeToAdd')}</>}
                              </div>
                            )}
                            {canEdit && isFillCorner && !isEditing && (
                              <span
                                data-board-fill="true"
                                title={t('grid.fillHandle')}
                                onMouseDown={(event) => {
                                  event.stopPropagation();
                                  event.preventDefault();
                                  dragMode.current = 'fill';
                                  setFillTo({ group: group.key, dept: dept.id, row });
                                }}
                                className="absolute -bottom-[3px] -right-[3px] z-[2] h-2.5 w-2.5 cursor-crosshair rounded-[2px] border border-white bg-navy-600 dark:border-slate-900 dark:bg-gold-400"
                              />
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {context && (
        <ContextMenu
          x={context.x}
          y={context.y}
          title={cursorTask?.title || t('grid.boardLayout')}
          actions={contextActions}
          onClose={() => { setContext(null); containerRef.current?.focus(); }}
        />
      )}
    </>
  );
}

/** A cell editor that grows with the text, because these jobs are written as sentences. */
function BoardCellEditor({
  value, initial, onCommit, onCancel, onChange, jobIndex, departmentId
}: {
  value: string;
  initial: string | null;
  onChange: (draft: string) => void;
  onCommit: (raw: string, after: EditDirection) => void;
  onCancel: () => void;
  /** Past jobs per department, for suggestions while typing */
  jobIndex: JobIndex;
  departmentId: string;
}) {
  const { t } = useLanguage();
  const [draft, setDraft] = useState(initial ?? value);
  /** The suggestion picked with the arrow keys; -1 is none, so Enter and Tab work as usual */
  const [highlight, setHighlight] = useState(-1);
  const listId = useId();
  const ref = useRef<HTMLTextAreaElement>(null);
  const done = useRef(false);
  const suggestions = useMemo(() => suggestJobs(jobIndex, departmentId, draft), [jobIndex, departmentId, draft]);
  const picked = highlight >= 0 ? suggestions[highlight] : undefined;

  useEffect(() => {
    const input = ref.current;
    if (!input) return;
    const end = input.value.length;
    input.setSelectionRange(end, end);
    input.style.height = 'auto';
    input.style.height = `${input.scrollHeight}px`;
  }, []);

  const finish = (after: EditDirection, text = draft) => {
    if (done.current) return;
    done.current = true;
    onCommit(text, after);
  };

  return (
    <div className="relative">
      <textarea
        ref={ref}
        autoFocus
        rows={1}
        aria-label={t('tasks.taskTitle')}
        aria-autocomplete="list"
        aria-expanded={suggestions.length > 0}
        aria-controls={suggestions.length > 0 ? listId : undefined}
        aria-activedescendant={picked ? `${listId}-${highlight}` : undefined}
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
          onChange(event.target.value);
          setHighlight(-1);
          event.target.style.height = 'auto';
          event.target.style.height = `${event.target.scrollHeight}px`;
        }}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
          if (event.key === 'ArrowDown' && suggestions.length > 0) {
            event.preventDefault();
            setHighlight((index) => Math.min(suggestions.length - 1, index + 1));
            return;
          }
          if (event.key === 'ArrowUp' && highlight >= 0) {
            event.preventDefault();
            setHighlight((index) => index - 1);
            return;
          }
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); finish('fill'); return; }
          if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); finish('down', picked ?? draft); return; }
          if (event.key === 'Tab') { event.preventDefault(); finish(event.shiftKey ? 'left' : 'right', picked ?? draft); return; }
          if (event.key === 'Escape') {
            event.preventDefault();
            // The first Escape only lets go of a picked suggestion
            if (picked) { setHighlight(-1); return; }
            done.current = true;
            onCancel();
          }
        }}
        onBlur={() => finish('stay')}
        className="block w-full select-text resize-none border-0 bg-white px-2.5 py-1.5 text-[13px] leading-snug text-slate-800 outline-none ring-2 ring-inset ring-navy-600 dark:bg-slate-900 dark:text-slate-100 dark:ring-gold-400"
      />
      <JobSuggestionList id={listId} suggestions={suggestions} highlight={highlight} onPick={(title) => finish('stay', title)} />
    </div>
  );
}
