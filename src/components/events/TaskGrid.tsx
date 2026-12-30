import { ContextMenu, type ContextAction } from '../ui/ContextMenu';
import { Segmented } from '../ui/Segmented';
import { TaskBoardGrid } from './TaskBoardGrid';
import { JobSuggestionList } from './JobSuggestionList';
import { useJobHistory } from '../../hooks/useJobHistory';
import { useUnsavedText } from '../../hooks/useUnsavedText';
import { suggestJobs, type JobIndex } from '../../lib/jobSuggestions';
import { inverseGridEntry, type GridHistoryEntry } from '../../lib/gridHistory';
import { followRows, nextRow } from '../../lib/followSelection';
import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import {
  ArrowDownToLine, Check, ClipboardPaste, Columns3, Copy, CopyPlus, EyeOff, GripVertical, Keyboard, Layers,
  LayoutGrid, List, Maximize2, Plus, Replace, Trash2, Undo2, Redo2, MoreHorizontal, Search, Table2, ChevronDown,
  Pencil, Loader2, X, Minimize2
} from 'lucide-react';
import { en } from '../../i18n/en';
import { th } from '../../i18n/th';
import { useLanguage, type TKey } from '../../i18n';
import { useToast } from '../ui/Toast';
import { useAuth } from '../../contexts/AuthContext';
import { useTaskMutations, type TaskInput, type TaskPatch } from '../../hooks/useTasks';
import { useSessionMutations } from '../../hooks/useSessions';
import { nextOrderOnDay } from '../../lib/sessionOrder';
import { sessionColor, WHOLE_EVENT_COLOR } from '../../lib/sessionColors';
import { PRIORITIES, TASK_STATUSES, TASK_STATUS_DOTS } from '../../lib/constants';
import { cn, combineDateTime, darkenColor, extractTime, formatDate, lightenColor, randomId, typingElsewhere } from '../../lib/utils';
import { filterOptions, matchOption, normalizeTimeInput, parseClipboardTable, toClipboardTable } from '../../lib/grid';
import { copyTasks, getTaskClipboard, taskToClipboardItem, useTaskClipboard } from '../../lib/taskClipboard';
import type { Department, EventSession, EventTask, Priority, TaskStatus } from '../../types';

/** Every field the grid can edit in a cell. */
export type GridField =
  | 'department_id'
  | 'session_id'
  | 'title'
  | 'assigned_staff'
  | 'work_location'
  | 'setup_location'
  | 'start_time'
  | 'completion_time'
  | 'priority'
  | 'status'
  | 'notes';

type RowValues = Record<GridField, string>;

interface ColumnDef {
  field: GridField;
  labelKey: TKey;
  type: 'text' | 'time' | 'select';
  width: number;
  /** The task title always stays visible */
  fixed?: boolean;
}

const COLUMNS: ColumnDef[] = [
  { field: 'title', labelKey: 'tasks.taskTitle', type: 'text', width: 280, fixed: true },
  { field: 'department_id', labelKey: 'common.department', type: 'select', width: 150 },
  { field: 'session_id', labelKey: 'sessions.title', type: 'select', width: 160 },
  { field: 'assigned_staff', labelKey: 'tasks.assignedStaff', type: 'text', width: 140 },
  { field: 'work_location', labelKey: 'tasks.workLocation', type: 'text', width: 150 },
  { field: 'setup_location', labelKey: 'tasks.setupLocation', type: 'text', width: 150 },
  { field: 'start_time', labelKey: 'tasks.startTime', type: 'time', width: 92 },
  { field: 'completion_time', labelKey: 'tasks.completionTime', type: 'time', width: 92 },
  { field: 'priority', labelKey: 'common.priority', type: 'select', width: 118 },
  { field: 'status', labelKey: 'common.status', type: 'select', width: 132 },
  { field: 'notes', labelKey: 'tasks.departmentNotes', type: 'text', width: 200 }
];

const HIDDEN_COLUMNS_KEY = 'eventops.gridHiddenColumns';

/**
 * Two ways to read the same worksheet. 'list' is the spreadsheet with one row
 * per job; 'board' is the layout the team has always used on paper, with a
 * column per department and the session written across the top of its block.
 */
type GridLayout = 'list' | 'board';

const LAYOUT_KEY = 'eventops.gridLayout';

function readLayout(): GridLayout {
  try {
    return localStorage.getItem(LAYOUT_KEY) === 'list' ? 'list' : 'board';
  } catch {
    return 'board';
  }
}

function readHiddenColumns(): GridField[] {
  try {
    const raw = localStorage.getItem(HIDDEN_COLUMNS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const allowed = new Set(COLUMNS.filter((c) => !c.fixed).map((c) => c.field as string));
    return parsed.filter((value): value is GridField => typeof value === 'string' && allowed.has(value));
  } catch {
    return [];
  }
}

/** Replace every occurrence of a plain string, optionally ignoring case. */
function replaceEvery(value: string, find: string, replacement: string, matchCase: boolean): string {
  if (!find) return value;
  const hay = matchCase ? value : value.toLocaleLowerCase();
  const needle = matchCase ? find : find.toLocaleLowerCase();
  let out = '';
  let from = 0;
  for (;;) {
    const at = hay.indexOf(needle, from);
    if (at === -1) return out + value.slice(from);
    out += value.slice(from, at) + replacement;
    from = at + needle.length;
  }
}

function emptyValues(): RowValues {
  return {
    department_id: '',
    session_id: '',
    title: '',
    assigned_staff: '',
    work_location: '',
    setup_location: '',
    start_time: '',
    completion_time: '',
    priority: 'medium',
    status: 'not_started',
    notes: ''
  };
}

function toRowValues(task: EventTask): RowValues {
  return {
    department_id: task.department_id,
    session_id: task.session_id ?? '',
    title: task.title,
    assigned_staff: task.assigned_staff,
    work_location: task.work_location,
    setup_location: task.setup_location,
    start_time: extractTime(task.start_time) ?? '',
    completion_time: extractTime(task.completion_time) ?? '',
    priority: task.priority,
    status: task.status,
    notes: task.notes
  };
}

interface GridRow {
  task: EventTask;
  values: RowValues;
  groupKey: string;
}

interface Selection {
  /** anchor: the active cell */
  r: number;
  c: number;
  /** focus: the far corner of the range */
  r2: number;
  c2: number;
}

type UndoEntry = GridHistoryEntry<GridField>;

interface TaskGridProps {
  eventId: string;
  eventDate: string;
  tasks: EventTask[];
  departments: Department[];
  sessions: EventSession[];
  canEdit: boolean;
  /** Opens the read only detail panel */
  onOpenTask: (task: EventTask) => void;
  /** Opens the full form, for description, instructions and attachments */
  onEditTask: (task: EventTask) => void;
  /** Opens the session form, so a session can be added without leaving the sheet */
  onAddSession?: () => void;
  renderSessionTools?: (session: EventSession) => ReactNode;
}

export function TaskGrid({
  eventId, eventDate, tasks: savedTasks, departments, sessions, canEdit, onOpenTask, onEditTask, onAddSession, renderSessionTools
}: TaskGridProps) {
  const { t, deptName, lang } = useLanguage();
  const { toast } = useToast();
  const { profile } = useAuth();
  const { createTasks, addTaskRow, insertTaskRows, updateTasks, deleteTasks, restoreTasks, timesLoaded } = useTaskMutations(eventId);
  const { createSession } = useSessionMutations(eventId);
  const rowsBusy = insertTaskRows.isPending || createTasks.isPending || deleteTasks.isPending || restoreTasks.isPending;
  const busy = rowsBusy || updateTasks.isPending || addTaskRow.isPending;
  const { notSaved, jobRemoved, jobHidden, sheetChanged } = useUnsavedText();
  const clipboard = useTaskClipboard();
  /** Each department's past jobs, suggested while a Title cell is typed in */
  const jobIndex = useJobHistory(canEdit);

  const sectionRef = useRef<HTMLElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const redoStack = useRef<UndoEntry[]>([]);
  const historyBusy = useRef(false);
  const actionBusy = useRef(false);
  const editVersion = useRef(0);
  const [redoDepth, setRedoDepth] = useState(0);
  const [rowsToAdd, setRowsToAdd] = useState(5);
  const [context, setContext] = useState<{x: number; y: number} | null>(null);
  const undoStack = useRef<UndoEntry[]>([]);
  const dragMode = useRef<'none' | 'select' | 'fill'>('none');
  /** The new row to go on in, unless the selection has been moved from where it was */
  const focusAfterCreate = useRef<{ id: string; field: GridField; from: Selection | null } | null>(null);
  /**
   * What the next reload brings of this person's own: rows taken away, which leaves the place to
   * the next one, or a row that went to another department or session, which is then shown.
   */
  const ownChange = useRef<{ kind: 'removed' | 'moved'; at: number } | null>(null);
  const skipScroll = useRef(false);
  const editDraft = useRef<string | null>(null);

  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [sessionFilter, setSessionFilter] = useState('all');
  const [comfortable, setComfortable] = useState(true);
  const [saveFailed, setSaveFailed] = useState(false);
  const [hiddenColumns, setHiddenColumns] = useState<GridField[]>(readHiddenColumns);
  const [layout, setLayout] = useState<GridLayout>(readLayout);
  const [fullScreen, setFullScreen] = useState(false);
  const [boardEscapeBlocked, setBoardEscapeBlocked] = useState(false);
  const [boardHasSelection, setBoardHasSelection] = useState(false);
  const [clearSelectionSignal, setClearSelectionSignal] = useState(0);
  const [columnMenuOpen, setColumnMenuOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [sel, setSel] = useState<Selection | null>(null);
  const [editing, setEditing] = useState<{ taskId: string; c: number; selection: string; initial: string | null; version?: number } | null>(null);
  const [pending, setPending] = useState<Record<string, Partial<RowValues>>>({});
  /** Pending values the database has taken, with the reload count. The reload after it shows what it holds, a colleague's later change included */
  const confirmed = useRef(new Map<string, { value: string; at: number }>());
  /** The number of the last save of each cell. When an earlier one fails, the later text is the one that counts */
  const lastSave = useRef(new Map<string, number>());
  const saveCount = useRef(0);
  /** Rows made by Enter on the last row: on the sheet at once, in the database a moment later */
  const [coming, setComing] = useState<Array<{ task: EventTask; savedAt: number | null }>>([]);
  const tasks = useMemo(() => {
    const saved = new Set(savedTasks.map((task) => task.id));
    const added = coming.map(({ task }) => task).filter((task) => !saved.has(task.id));
    return added.length > 0 ? [...savedTasks, ...added] : savedTasks;
  }, [savedTasks, coming]);
  const [fillTo, setFillTo] = useState<{ r: number; c: number } | null>(null);
  const [undoDepth, setUndoDepth] = useState(0);
  // Find and replace, over the whole sheet or just the selected cells
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [replaceInSelection, setReplaceInSelection] = useState(false);
  // Dragging a row by its number to a new place in the sheet
  const [dragRows, setDragRows] = useState<{ top: number; bottom: number } | null>(null);
  const [dropAt, setDropAt] = useState<{ index: number; below: boolean } | null>(null);

  useEffect(() => {
    if (!fullScreen) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    sectionRef.current?.querySelector<HTMLElement>('[data-grid-scroll]')?.focus();
    return () => { document.body.style.overflow = overflow; };
  }, [fullScreen]);

  useEffect(() => {
    if (!fullScreen) return;
    const exit = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      if (columnMenuOpen || helpOpen || replaceOpen || context || editing) return;
      if (layout === 'board' && boardEscapeBlocked) return;
      if (document.querySelector('[role="dialog"], [role="menu"]')) return;
      event.preventDefault();
      if (layout === 'board' ? boardHasSelection : sel) {
        if (layout === 'board') setClearSelectionSignal(signal => signal + 1);
        else setSel(null);
        return;
      }
      setFullScreen(false);
    };
    document.addEventListener('keydown', exit);
    return () => document.removeEventListener('keydown', exit);
  }, [fullScreen, columnMenuOpen, helpOpen, replaceOpen, context, editing, layout, boardEscapeBlocked, boardHasSelection, sel]);

  const columns = useMemo(
    () => COLUMNS.filter((column) => column.fixed || !hiddenColumns.includes(column.field)),
    [hiddenColumns]
  );

  useEffect(() => {
    try {
      localStorage.setItem(HIDDEN_COLUMNS_KEY, JSON.stringify(hiddenColumns));
    } catch {
      // Storage can be blocked; the grid still works for this visit
    }
  }, [hiddenColumns]);

  useEffect(() => {
    try {
      localStorage.setItem(LAYOUT_KEY, layout);
    } catch {
      // Storage can be blocked; the choice just lasts this visit
    }
  }, [layout]);

  // ---------- rows, ordered the way the board reads: session, department, then task order ----------

  const sessionLabel = useCallback(
    (session: EventSession) => {
      const date = formatDate(session.session_date, lang, 'd MMM');
      const parts = [session.title || date];
      if (session.title) parts.push(date);
      if (session.location) parts.push(session.location);
      return parts.join(' - ');
    },
    [lang]
  );

  const { rows, bands } = useMemo(() => {
    const deptOrder = new Map(departments.map((dept, index) => [dept.id, index]));
    const sessionOrder = new Map(sessions.map((session, index) => [session.id, index + 1]));
    const groupOf = (task: EventTask) =>
      task.session_id && sessionOrder.has(task.session_id) ? task.session_id : '';

    const ordered = tasks.filter(task =>
      (!departmentFilter || task.department_id === departmentFilter) &&
      (sessionFilter === 'all' || (task.session_id ?? '') === sessionFilter) &&
      (!search.trim() || [task.title, task.assigned_staff, task.work_location, task.setup_location].join(' ').toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
    ).sort((a, b) => {
      const ga = sessionOrder.get(groupOf(a)) ?? 0;
      const gb = sessionOrder.get(groupOf(b)) ?? 0;
      return (
        ga - gb ||
        (deptOrder.get(a.department_id) ?? 99) - (deptOrder.get(b.department_id) ?? 99) ||
        a.sort_order - b.sort_order ||
        a.created_at.localeCompare(b.created_at)
      );
    });

    const built: GridRow[] = ordered.map((task) => ({
      task,
      values: { ...toRowValues(task), ...(pending[task.id] ?? {}) },
      groupKey: groupOf(task)
    }));

    const labels = new Map<number, { label: string; color: string; session: EventSession | null }>();
    let previous: string | null = null;
    built.forEach((row, index) => {
      if (row.groupKey === previous) return;
      previous = row.groupKey;
      if (!row.groupKey) {
        if (sessions.length > 0) {
          labels.set(index, { label: t('sessions.generalTasks'), color: WHOLE_EVENT_COLOR, session: null });
        }
        return;
      }
      const session = sessions.find((item) => item.id === row.groupKey);
      if (session) labels.set(index, { label: sessionLabel(session), color: sessionColor(sessions, session.id), session });
    });

    return { rows: built, bands: labels };
  }, [tasks, departments, sessions, pending, sessionLabel, t, search, departmentFilter, sessionFilter]);

  useLayoutEffect(() => { setSel(null); setEditing(null); setContext(null); }, [search, departmentFilter, sessionFilter]);
  const visibleIds = rows.map(row => row.task.id).join('|');
  useEffect(() => { setContext(null); }, [visibleIds, hiddenColumns]);

  const rowById = useMemo(() => new Map(rows.map((row) => [row.task.id, row])), [rows]);

  // When the jobs are reloaded the selection goes with them, so what is typed or deleted next
  // hits the row that was picked, never one that slid into its place.
  const shown = useRef({ tasks, sessions, departments, ids: [] as string[] });
  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = { tasks, sessions, departments, ids: rows.map((row) => row.task.id) };
    // Sessions put in another order move the rows as well, with every job unchanged
    if (before.tasks === tasks && before.sessions === sessions && before.departments === departments) return;
    // A reload that was under way before the change does not know about it yet
    const own = ownChange.current && ownChange.current.at < timesLoaded() ? ownChange.current.kind : null;
    if (own) ownChange.current = null;
    if (!sel) return;
    const next = followRows(before.ids, shown.current.ids, sel)
      ?? (own === 'removed' ? nextRow(before.ids, shown.current.ids, sel) : null);
    if (next && next.r === sel.r && next.r2 === sel.r2) return;
    // A colleague's change never scrolls the view away from what is being read
    skipScroll.current = own !== 'moved';
    setSel(next);
  }, [tasks, sessions, departments, rows, sel]);

  // The cell being typed in belongs to its job. Once the job is off the sheet, the text goes into a message
  useEffect(() => {
    if (!editing || rowById.has(editing.taskId)) return;
    const draft = columns[editing.c]?.type === 'select' ? null : editDraft.current;
    if (tasks.some((task) => task.id === editing.taskId)) jobHidden(draft);
    else jobRemoved(draft);
    setEditing(null);
  });

  /** The session colour a row carries down its left edge */
  const rowColor = useCallback(
    (row: GridRow) => sessionColor(sessions, row.groupKey || null),
    [sessions]
  );

  // Drop optimistic values and rows once the server confirms them
  useLayoutEffect(() => {
    const loads = timesLoaded();
    const saved = new Set(savedTasks.map((task) => task.id));
    setComing((prev) => {
      const left = prev.filter(({ task, savedAt }) => !saved.has(task.id) && (savedAt === null || savedAt >= loads));
      return left.length < prev.length ? left : prev;
    });
    const taken = new Map([...confirmed.current].filter(([, { at }]) => at < loads));
    for (const cell of taken.keys()) confirmed.current.delete(cell);
    setPending((prev) => {
      const ids = Object.keys(prev);
      if (ids.length === 0) return prev;
      const serverById = new Map(tasks.map((task) => [task.id, toRowValues(task)]));
      const next: Record<string, Partial<RowValues>> = {};
      let changed = false;
      for (const id of ids) {
        const server = serverById.get(id);
        if (!server) {
          changed = true;
          continue;
        }
        const remaining: Partial<RowValues> = {};
        let kept = 0;
        for (const [field, value] of Object.entries(prev[id]) as Array<[GridField, string]>) {
          if (server[field] === value || taken.get(`${id} ${field}`)?.value === value) changed = true;
          else {
            remaining[field] = value;
            kept += 1;
          }
        }
        if (kept > 0) next[id] = remaining;
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [savedTasks]);

  // Keep the selection inside the grid as rows come and go
  useEffect(() => {
    setSel((prev) => {
      if (!prev) return prev;
      if (rows.length === 0) return null;
      const maxRow = rows.length - 1;
      const maxCol = columns.length - 1;
      const clamped: Selection = {
        r: Math.min(prev.r, maxRow),
        c: Math.min(prev.c, maxCol),
        r2: Math.min(prev.r2, maxRow),
        c2: Math.min(prev.c2, maxCol)
      };
      const same =
        clamped.r === prev.r && clamped.c === prev.c && clamped.r2 === prev.r2 && clamped.c2 === prev.c2;
      return same ? prev : clamped;
    });
  }, [rows.length, columns.length]);

  // After a row is created, put the cursor in it so typing can continue, unless the person
  // has already gone on to another cell or another field
  useLayoutEffect(() => {
    const target = focusAfterCreate.current;
    if (!target) return;
    const rowIndex = rows.findIndex((row) => row.task.id === target.id);
    if (rowIndex === -1) return;
    const colIndex = columns.findIndex((column) => column.field === target.field);
    focusAfterCreate.current = null;
    if (editing || (sel && sel !== target.from) || typingElsewhere(containerRef.current)) return;
    skipScroll.current = false;
    setSel({ r: rowIndex, c: Math.max(colIndex, 0), r2: rowIndex, c2: Math.max(colIndex, 0) });
    containerRef.current?.focus();
  }, [rows, columns, undoDepth, editing, sel]);

  // End a drag even if the pointer leaves the table
  useEffect(() => {
    const stop = () => {
      if (dragMode.current === 'fill' && fillTo) void applyFill(fillTo);
      dragMode.current = 'none';
      setFillTo(null);
    };
    document.addEventListener('mouseup', stop);
    return () => document.removeEventListener('mouseup', stop);
  });

  useEffect(() => {
    const skip = skipScroll.current;
    skipScroll.current = false;
    if (!sel || skip) return;
    const cell = containerRef.current?.querySelector(`[data-cell="${sel.r}-${sel.c}"]`);
    (cell as HTMLElement | null)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [sel]);

  // Escape closes the toolbar menus
  useEffect(() => {
    if (!columnMenuOpen && !helpOpen && !replaceOpen) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setColumnMenuOpen(false);
      setHelpOpen(false);
      setReplaceOpen(false);
    };
    document.addEventListener('keydown', onEscape);
    return () => document.removeEventListener('keydown', onEscape);
  }, [columnMenuOpen, helpOpen, replaceOpen]);

  // A drag never survives the rows changing under it
  useEffect(() => { setDragRows(null); setDropAt(null); }, [visibleIds]);

  // ---------- option lists, matched in both languages when pasting ----------

  const deptOptions = useMemo(
    () => departments.map((dept) => ({ value: dept.id, labels: [dept.code, dept.name_en, dept.name_th] })),
    [departments]
  );
  const sessionOptions = useMemo(
    () =>
      sessions.map((session) => ({
        value: session.id,
        labels: [session.title, session.session_date, sessionLabel(session)].filter(Boolean)
      })),
    [sessions, sessionLabel]
  );
  const priorityOptions = useMemo(
    () => PRIORITIES.map((value) => ({ value, labels: [en.priority[value], th.priority[value]] })),
    []
  );
  const statusOptions = useMemo(
    () => TASK_STATUSES.map((value) => ({ value, labels: [en.taskStatus[value], th.taskStatus[value]] })),
    []
  );

  const optionsFor = useCallback(
    (field: GridField) => {
      if (field === 'department_id') return deptOptions;
      if (field === 'session_id') return sessionOptions;
      if (field === 'priority') return priorityOptions;
      if (field === 'status') return statusOptions;
      return [];
    },
    [deptOptions, sessionOptions, priorityOptions, statusOptions]
  );

  const choicesFor = (field: GridField) => {
    const choices = optionsFor(field).map((option) => {
      const label = field === 'department_id' ? deptName(departments.find((dept) => dept.id === option.value))
        : field === 'session_id' ? sessionLabel(sessions.find((session) => session.id === option.value)!)
          : field === 'priority' ? t(`priority.${option.value as Priority}`)
            : t(`taskStatus.${option.value as TaskStatus}`);
      return { ...option, label, labels: [...option.labels, label] };
    });
    return field === 'session_id'
      ? [{ value: '', label: t('sessions.whole'), labels: [en.sessions.whole, th.sessions.whole] }, ...choices]
      : choices;
  };

  const displayValue = useCallback(
    (row: GridRow, column: ColumnDef): string => {
      const value = row.values[column.field];
      if (column.field === 'department_id') return deptName(departments.find((dept) => dept.id === value));
      if (column.field === 'session_id') {
        const session = sessions.find((item) => item.id === value);
        return session ? sessionLabel(session) : t('sessions.whole');
      }
      if (column.field === 'priority') return t(`priority.${value as Priority}`);
      if (column.field === 'status') return t(`taskStatus.${value as TaskStatus}`);
      return value;
    },
    [departments, sessions, deptName, sessionLabel, t]
  );

  const parseCellInput = useCallback(
    (column: ColumnDef, raw: string): string | null => {
      if (column.type === 'text') return raw.replace(/\s+$/, '');
      if (column.type === 'time') {
        if (raw.trim() === '') return '';
        return normalizeTimeInput(raw) || null;
      }
      if (column.field === 'session_id' && raw.trim() === '') return '';
      return matchOption(raw, optionsFor(column.field));
    },
    [optionsFor]
  );

  // ---------- writing ----------

  const toDbPatch = useCallback(
    (values: Partial<RowValues>, current?: RowValues): TaskInput => {
      const patch: TaskInput = {};
      const sessionId = values.session_id ?? current?.session_id;
      const date = sessions.find(session => session.id === sessionId)?.session_date ?? eventDate;
      for (const [field, value] of Object.entries(values) as Array<[GridField, string]>) {
        switch (field) {
          case 'department_id':
            if (value) patch.department_id = value;
            break;
          case 'session_id':
            patch.session_id = value || null;
            break;
          case 'title':
            patch.title = value;
            break;
          case 'assigned_staff':
            patch.assigned_staff = value;
            break;
          case 'work_location':
            patch.work_location = value;
            break;
          case 'setup_location':
            patch.setup_location = value;
            break;
          case 'notes':
            patch.notes = value;
            break;
          case 'start_time':
            patch.start_time = combineDateTime(date, value || null);
            break;
          case 'completion_time':
            patch.completion_time = combineDateTime(date, value || null);
            break;
          case 'priority':
            if ((PRIORITIES as string[]).includes(value)) patch.priority = value as Priority;
            break;
          case 'status':
            if ((TASK_STATUSES as string[]).includes(value)) patch.status = value as TaskStatus;
            break;
        }
      }
      if ('session_id' in values && current) {
        if (!('start_time' in values)) patch.start_time = combineDateTime(date, current.start_time || null);
        if (!('completion_time' in values)) patch.completion_time = combineDateTime(date, current.completion_time || null);
      }
      return patch;
    },
    [eventDate, sessions]
  );

  const pushUndo = useCallback((entry: UndoEntry) => {
    redoStack.current = [];
    setRedoDepth(0);
    undoStack.current.push(entry);
    if (undoStack.current.length > 30) undoStack.current.shift();
    setUndoDepth(undoStack.current.length);
  }, []);

  const commitUpdates = useCallback(
    async (changes: Array<{ id: string; values: Partial<RowValues> }>, undoable = true) => {
      const real = changes.filter((change) => Object.keys(change.values).length > 0);
      if (!canEdit || real.length === 0) return;

      // The row as it is on screen, with the cells that are still being saved
      const current = new Map(real.map(({ id }) => {
        const task = tasks.find((item) => item.id === id);
        return [id, rowById.get(id)?.values ?? (task && toRowValues(task))];
      }));
      const before = real.map(({ id, values }) => {
        const source = current.get(id);
        const previous: Partial<RowValues> = {};
        if (source) for (const field of Object.keys(values) as GridField[]) previous[field] = source[field];
        return { id, values: previous };
      });
      const save = (saveCount.current += 1);
      const cells = real.flatMap(({ id, values }) => (Object.entries(values) as Array<[GridField, string]>).map(([field, value]) => ({ id, field, value })));
      for (const { id, field } of cells) lastSave.current.set(`${id} ${field}`, save);

      setPending((prev) => {
        const next = { ...prev };
        for (const { id, values } of real) next[id] = { ...(next[id] ?? {}), ...values };
        return next;
      });
      setSaveFailed(false);

      try {
        const patches: TaskPatch[] = real.map(({ id, values }) => ({ id, ...toDbPatch(values, current.get(id)) }));
        await updateTasks.mutateAsync(patches);
        for (const { id, values } of real) for (const [field, value] of Object.entries(values)) confirmed.current.set(`${id} ${field}`, { value, at: timesLoaded() });
        if (real.some(({ values }) => values.department_id !== undefined || values.session_id !== undefined)) ownChange.current = { kind: 'moved', at: timesLoaded() };
        if (undoable) pushUndo({ kind: 'update', patches: before });
        return true;
      } catch {
        // A cell typed in again since has its later text on the way, and that is the one that counts
        const missing = cells.filter(({ id, field }) => lastSave.current.get(`${id} ${field}`) === save);
        if (missing.length === 0) return true;
        setSaveFailed(true);
        setPending((prev) => {
          const next = { ...prev };
          for (const { id, field } of missing) {
            const entry = { ...next[id] };
            delete entry[field];
            if (Object.keys(entry).length > 0) next[id] = entry;
            else delete next[id];
          }
          return next;
        });
        if (missing.length < cells.length) {
          // The person has gone on, so the other texts go into a message
          const texts = missing.filter(({ field }) => COLUMNS.find((column) => column.field === field)?.type !== 'select').map(({ value }) => value);
          notSaved([...new Set(texts.filter(Boolean))].join(', '));
          return true;
        }
        toast(t('common.errorGeneric'), 'error');
        return false;
      }
    },
    [canEdit, rowById, pushUndo, toDbPatch, updateTasks, notSaved, toast, t, tasks]
  );

  const nextSortOrder = useCallback(
    (sessionId: string, departmentId: string) => {
      const group = tasks.filter(
        (task) => (task.session_id ?? '') === sessionId && task.department_id === departmentId
      );
      return group.reduce((max, task) => Math.max(max, task.sort_order), -1) + 1;
    },
    [tasks]
  );

  const toInsert = useCallback(
    (values: RowValues, sortOrder: number, extra?: { description?: string; instructions?: string }): TaskInput => ({
      event_id: eventId,
      department_id: values.department_id || departments[0]?.id,
      session_id: values.session_id || null,
      title: values.title,
      description: extra?.description ?? '',
      instructions: extra?.instructions ?? '',
      work_location: values.work_location,
      setup_location: values.setup_location,
      assigned_staff: values.assigned_staff,
      start_time: combineDateTime(sessions.find(session => session.id === values.session_id)?.session_date ?? eventDate, values.start_time || null),
      completion_time: combineDateTime(sessions.find(session => session.id === values.session_id)?.session_date ?? eventDate, values.completion_time || null),
      priority: (PRIORITIES as string[]).includes(values.priority) ? (values.priority as Priority) : 'medium',
      status: (TASK_STATUSES as string[]).includes(values.status) ? (values.status as TaskStatus) : 'not_started',
      notes: values.notes,
      sort_order: sortOrder,
      created_by: profile?.id ?? null
    }),
    [eventId, eventDate, departments, profile?.id, sessions]
  );

  const bounds = useMemo(() => {
    if (!sel) return null;
    return {
      top: Math.min(sel.r, sel.r2),
      bottom: Math.max(sel.r, sel.r2),
      left: Math.min(sel.c, sel.c2),
      right: Math.max(sel.c, sel.c2)
    };
  }, [sel]);

  // ---------- selection ----------

  const selectCell = (r: number, c: number, extend = false) => {
    setSel((prev) =>
      extend && prev
        ? { ...prev, r2: Math.max(0, Math.min(r, rows.length - 1)), c2: Math.max(0, Math.min(c, columns.length - 1)) }
        : {
            r: Math.max(0, Math.min(r, rows.length - 1)),
            c: Math.max(0, Math.min(c, columns.length - 1)),
            r2: Math.max(0, Math.min(r, rows.length - 1)),
            c2: Math.max(0, Math.min(c, columns.length - 1))
          }
    );
  };

  const move = (dr: number, dc: number, extend: boolean) => {
    if (!sel) {
      selectCell(0, 0);
      return;
    }
    if (extend) selectCell(sel.r2 + dr, sel.c2 + dc, true);
    else selectCell(sel.r + dr, sel.c + dc);
  };

  const inSelection = (r: number, c: number) =>
    !!bounds && r >= bounds.top && r <= bounds.bottom && c >= bounds.left && c <= bounds.right;

  /** The jobs a Ctrl+Enter writes to: the selected rows, or only the one being typed in */
  const fillIds = (r: number) => (bounds && r >= bounds.top && r <= bounds.bottom ? rows.slice(bounds.top, bounds.bottom + 1) : rows.slice(r, r + 1))
    .map((row) => row.task.id);

  const startEdit = (r: number, c: number, initial: string | null = null) => {
    // The next cell can be typed in while one is being saved, but not while rows come and go
    if (!canEdit || rowsBusy || actionBusy.current || historyBusy.current || !rows[r] || !columns[c]) return;
    editDraft.current = initial;
    setEditing({ taskId: rows[r].task.id, c, selection: JSON.stringify(fillIds(r)), initial, version: ++editVersion.current });
  };

  // ---------- clipboard ----------

  const selectionAsTable = (): string[][] => {
    if (!bounds) return [];
    const table: string[][] = [];
    for (let r = bounds.top; r <= bounds.bottom; r += 1) {
      const row = rows[r];
      if (!row) continue;
      const cells: string[] = [];
      for (let c = bounds.left; c <= bounds.right; c += 1) cells.push(displayValue(row, columns[c]));
      table.push(cells);
    }
    return table;
  };

  const stashSelectedTasks = () => {
    if (!bounds) return 0;
    const selected = rows.slice(bounds.top, bounds.bottom + 1).map((row) => row.task);
    if (selected.length === 0) return 0;
    copyTasks(selected.map(taskToClipboardItem), `${selected.length} ${t('grid.tasksWord')}`);
    return selected.length;
  };

  const handleCopy = (event: React.ClipboardEvent) => {
    if (editing) return;
    const table = selectionAsTable();
    if (table.length === 0) return;
    event.preventDefault();
    event.clipboardData.setData('text/plain', toClipboardTable(table));
    stashSelectedTasks();
  };

  const applyTable = async (table: string[][], behindOthers = false) => {
    if (!bounds || !canEdit || (busy && !behindOthers) || table.length === 0) return false;

    // Validate the complete paste before changing any cells.
    const single = table.length === 1 && table[0].length === 1;
    for (let r = 0; r < table.length; r += 1) {
      const cells = single ? Array.from({ length: bounds.right - bounds.left + 1 }, () => table[0][0]) : table[r];
      for (let c = 0; c < cells.length; c += 1) {
        const column = columns[bounds.left + c];
        if (!column || parseCellInput(column, cells[c]) === null) {
          toast(lang === 'th' ? `ข้อมูลไม่ถูกต้อง แถว ${r + 1} คอลัมน์ ${column ? t(column.labelKey) : c + 1}` : `Invalid value at pasted row ${r + 1}, column ${column ? t(column.labelKey) : c + 1}`, 'error');
          return false;
        }
      }
    }

    // One copied cell fills the whole selection, exactly like a spreadsheet
    if (table.length === 1 && table[0].length === 1) {
      const raw = table[0][0];
      const changes: Array<{ id: string; values: Partial<RowValues> }> = [];
      for (let r = bounds.top; r <= bounds.bottom; r += 1) {
        const row = rows[r];
        if (!row) continue;
        const values: Partial<RowValues> = {};
        for (let c = bounds.left; c <= bounds.right; c += 1) {
          const parsed = parseCellInput(columns[c], raw);
          if (parsed !== null) values[columns[c].field] = parsed;
        }
        changes.push({ id: row.task.id, values });
      }
      return (await commitUpdates(changes)) === true;
    }

    const changes: Array<{ id: string; values: Partial<RowValues> }> = [];
    const inserts: TaskInput[] = [];
    const lastRow = rows[rows.length - 1];
    const base: RowValues = {
      ...emptyValues(),
      department_id: rows[bounds.top]?.values.department_id ?? lastRow?.values.department_id ?? departments[0]?.id ?? '',
      session_id: rows[bounds.top]?.values.session_id ?? lastRow?.values.session_id ?? ''
    };
    const sortCounters = new Map<string, number>();

    table.forEach((cells, offset) => {
      const r = bounds.top + offset;
      const values: Partial<RowValues> = {};
      cells.forEach((raw, index) => {
        const column = columns[bounds.left + index];
        if (!column) return false;
        const parsed = parseCellInput(column, raw);
        if (parsed !== null) values[column.field] = parsed;
      });
      const row = rows[r];
      if (row) {
        changes.push({ id: row.task.id, values });
        return false;
      }
      const merged: RowValues = { ...base, ...values };
      const key = `${merged.session_id}|${merged.department_id}`;
      const start = sortCounters.get(key) ?? nextSortOrder(merged.session_id, merged.department_id);
      sortCounters.set(key, start + 1);
      inserts.push(toInsert(merged, start));
    });

    if (changes.length && !(await commitUpdates(changes))) return false;
    if (inserts.length > 0) {
      try {
        const created = await createTasks.mutateAsync(inserts);
        pushUndo({ kind: 'create', ids: created.map((task) => task.id) });
        toast(`${t('grid.rowsAdded')} ${created.length}`);
      } catch {
        toast(t('common.errorGeneric'), 'error');
        return false;
      }
    }
    return true;
  };

  const handlePaste = (event: React.ClipboardEvent) => {
    if (editing || !canEdit || busy) return;
    const text = event.clipboardData.getData('text/plain');
    if (!text) return;
    event.preventDefault();
    void applyTable(parseClipboardTable(text));
  };

  const clearRange = async () => {
    if (!bounds || !canEdit || busy) return;
    const changes: Array<{ id: string; values: Partial<RowValues> }> = [];
    for (let r = bounds.top; r <= bounds.bottom; r += 1) {
      const row = rows[r];
      if (!row) continue;
      const values: Partial<RowValues> = {};
      for (let c = bounds.left; c <= bounds.right; c += 1) {
        const column = columns[c];
        // Department, priority and status always hold a value, so they are left alone
        if (column.field === 'department_id' || column.field === 'priority' || column.field === 'status') continue;
        values[column.field] = '';
      }
      changes.push({ id: row.task.id, values });
    }
    await commitUpdates(changes);
  };

  const handleCut = (event: React.ClipboardEvent) => {
    if (editing) return;
    handleCopy(event);
    if (canEdit) void clearRange();
  };

  // ---------- fill ----------

  const fillDown = async () => {
    if (!bounds || !canEdit || busy) return;
    let source = bounds.top;
    let firstTarget = bounds.top + 1;
    if (bounds.top === bounds.bottom) {
      if (bounds.top === 0) return;
      source = bounds.top - 1;
      firstTarget = bounds.top;
    }
    const from = rows[source];
    if (!from) return;
    const changes: Array<{ id: string; values: Partial<RowValues> }> = [];
    for (let r = firstTarget; r <= bounds.bottom; r += 1) {
      const row = rows[r];
      if (!row) continue;
      const values: Partial<RowValues> = {};
      for (let c = bounds.left; c <= bounds.right; c += 1) values[columns[c].field] = from.values[columns[c].field];
      changes.push({ id: row.task.id, values });
    }
    await commitUpdates(changes);
  };

  /**
   * Dragging the corner handle fills along one axis, the one the pointer moved
   * furthest on, the way a spreadsheet does. Both are offered because a session
   * often needs the same staff written down a column and the same location
   * written across a row.
   */
  const fillAxis = (to: { r: number; c: number }): 'down' | 'up' | 'right' | 'left' | null => {
    if (!bounds) return null;
    const down = to.r - bounds.bottom;
    const up = bounds.top - to.r;
    const right = to.c - bounds.right;
    const left = bounds.left - to.c;
    const vertical = Math.max(down, up);
    const horizontal = Math.max(right, left);
    if (vertical <= 0 && horizontal <= 0) return null;
    if (horizontal > vertical) return right > left ? 'right' : 'left';
    return down > up ? 'down' : 'up';
  };

  /**
   * A column across is only worth filling into when it holds the same kind of
   * thing. A department is not a status and a name is not a time, so those
   * cells are left alone rather than filled with something nobody meant.
   */
  const acceptsFrom = (target: number, source: number) => {
    const to = columns[target];
    const from = columns[source];
    if (!to || !from) return false;
    if (to.field === from.field) return true;
    return to.type === from.type && to.type !== 'select';
  };

  const applyFill = async (to: { r: number; c: number }) => {
    if (!bounds || !canEdit) return;
    const axis = fillAxis(to);
    if (!axis) return;
    const changes = new Map<string, Partial<RowValues>>();
    const write = (row: GridRow, field: GridField, value: string) => {
      const values = changes.get(row.task.id) ?? {};
      values[field] = value;
      changes.set(row.task.id, values);
    };

    let next: Selection = { r: bounds.top, c: bounds.left, r2: bounds.bottom, c2: bounds.right };

    if (axis === 'down' || axis === 'up') {
      const height = bounds.bottom - bounds.top + 1;
      const first = axis === 'down' ? bounds.bottom + 1 : Math.max(to.r, 0);
      const last = axis === 'down' ? Math.min(to.r, rows.length - 1) : bounds.top - 1;
      for (let r = first; r <= last; r += 1) {
        const row = rows[r];
        // The pattern repeats, so a block of three fills three, three, three
        const offset = ((((r - bounds.top) % height) + height) % height);
        const from = rows[bounds.top + offset];
        if (!row || !from) continue;
        for (let c = bounds.left; c <= bounds.right; c += 1) write(row, columns[c].field, from.values[columns[c].field]);
      }
      next = { r: Math.min(bounds.top, first), c: bounds.left, r2: Math.max(bounds.bottom, last), c2: bounds.right };
    } else {
      const width = bounds.right - bounds.left + 1;
      const first = axis === 'right' ? bounds.right + 1 : Math.max(to.c, 0);
      const last = axis === 'right' ? Math.min(to.c, columns.length - 1) : bounds.left - 1;
      let refused = 0;
      for (let c = first; c <= last; c += 1) {
        const offset = ((((c - bounds.left) % width) + width) % width);
        const source = bounds.left + offset;
        if (!acceptsFrom(c, source)) { refused += 1; continue; }
        for (let r = bounds.top; r <= bounds.bottom; r += 1) {
          const row = rows[r];
          if (!row) continue;
          write(row, columns[c].field, row.values[columns[source].field]);
        }
      }
      if (changes.size === 0) {
        if (refused > 0) toast(t('grid.fillNotAcross'), 'error');
        return;
      }
      next = { r: bounds.top, c: Math.min(bounds.left, first), r2: bounds.bottom, c2: Math.max(bounds.right, last) };
    }

    if (changes.size === 0) return;
    setSel(next);
    await commitUpdates([...changes].map(([id, values]) => ({ id, values })));
  };

  // ---------- rows ----------

  /** A new row belongs to what is filtered on, else to the department and the session of the row above it */
  const newRowValues = (above?: RowValues): RowValues => ({
    ...emptyValues(),
    department_id: departmentFilter || above?.department_id || departments[0]?.id || '',
    session_id: sessionFilter !== 'all' ? sessionFilter : above?.session_id ?? ''
  });

  /**
   * Enter on the last row goes on in a new one. It is on the sheet at once, so it can be typed in
   * straight away; the database gets it right after the cell above it.
   */
  const goOnBelow = async (above: RowValues, c: number) => {
    setSearch('');
    const values = newRowValues(above);
    const row: TaskPatch = { ...toInsert(values, nextSortOrder(values.session_id, values.department_id)), id: randomId() };
    const now = new Date().toISOString();
    focusAfterCreate.current = { id: row.id, field: columns[c].field, from: sel };
    setComing((prev) => [...prev, { task: { ...row, created_at: now, updated_at: now, deleted_at: null } as EventTask, savedAt: null }]);
    try {
      await addTaskRow.mutateAsync(row);
      setComing((prev) => prev.map((item) => (item.task.id === row.id ? { ...item, savedAt: timesLoaded() } : item)));
      pushUndo({ kind: 'create', ids: [row.id] });
    } catch {
      toast(t('common.errorGeneric'), 'error');
      const typed = latest.current.editing;
      flushSync(() => {
        if (typed?.taskId === row.id) {
          notSaved(columns[typed.c]?.type === 'select' ? null : editDraft.current);
          setEditing(null);
        }
        // The cursor goes back to the row above
        ownChange.current = { kind: 'removed', at: -1 };
        setComing((prev) => prev.filter((item) => item.task.id !== row.id));
      });
    }
  };

  const addRows = async (count = 1) => {
    if (!canEdit || busy || actionBusy.current) return;
    setSearch('');
    const seed = newRowValues(rows[bounds?.bottom ?? rows.length - 1]?.values);
    if (!seed.department_id) {
      toast(t('validation.departmentRequired'), 'error');
      return;
    }
    const start = nextSortOrder(seed.session_id, seed.department_id);
    const inserts = Array.from({ length: count }, (_, index) => toInsert(seed, start + index));
    try {
      const created = await createTasks.mutateAsync(inserts);
      pushUndo({ kind: 'create', ids: created.map((task) => task.id) });
      if (created[0]) focusAfterCreate.current = { id: created[0].id, field: 'title', from: sel };
    } catch {
      toast(t('common.errorGeneric'), 'error');
    }
  };

  const duplicateRows = async () => {
    if (!bounds || !canEdit || busy) return;
    const sources = rows.slice(bounds.top, bounds.bottom + 1);
    if (sources.length === 0) return;
    const counters = new Map<string, number>();
    const inserts = sources.map((row) => {
      const key = `${row.values.session_id}|${row.values.department_id}`;
      const start = counters.get(key) ?? nextSortOrder(row.values.session_id, row.values.department_id);
      counters.set(key, start + 1);
      return toInsert(row.values, start, {
        description: row.task.description,
        instructions: row.task.instructions
      });
    });
    try {
      const created = await createTasks.mutateAsync(inserts);
      pushUndo({ kind: 'create', ids: created.map((task) => task.id) });
      if (created[0]) focusAfterCreate.current = { id: created[0].id, field: 'title', from: sel };
      toast(`${t('grid.duplicated')} ${created.length}`);
    } catch {
      toast(t('common.errorGeneric'), 'error');
    }
  };

  const removeRows = async () => {
    if (!bounds || !canEdit || busy) return;
    const ids = rows.slice(bounds.top, bounds.bottom + 1).map((row) => row.task.id);
    if (ids.length === 0) return;
    try {
      await deleteTasks.mutateAsync(ids);
      ownChange.current = { kind: 'removed', at: timesLoaded() };
      pushUndo({ kind: 'delete', ids });
      toast(t('grid.deletedUndoHint'));
    } catch {
      toast(t('common.errorGeneric'), 'error');
    }
  };

  const pasteCopiedTasks = async () => {
    const clip = getTaskClipboard();
    if (!clip || !canEdit || busy) return;
    const reference = rows[bounds?.top ?? rows.length - 1]?.values;
    const departmentId = reference?.department_id || departments[0]?.id;
    if (!departmentId) return;
    const sessionId = reference?.session_id ?? '';
    const start = nextSortOrder(sessionId, departmentId);
    const inserts: TaskInput[] = clip.items.map((item, index) => ({
      event_id: eventId,
      department_id: departmentId,
      session_id: sessionId || null,
      title: item.title,
      description: item.description,
      instructions: item.instructions,
      work_location: item.work_location,
      setup_location: item.setup_location,
      assigned_staff: item.assigned_staff,
      start_time: combineDateTime(sessions.find(session => session.id === sessionId)?.session_date ?? eventDate, item.start_time),
      completion_time: combineDateTime(sessions.find(session => session.id === sessionId)?.session_date ?? eventDate, item.completion_time),
      priority: item.priority,
      status: 'not_started',
      notes: item.notes,
      sort_order: start + index,
      created_by: profile?.id ?? null
    }));
    try {
      const created = await createTasks.mutateAsync(inserts);
      pushUndo({ kind: 'create', ids: created.map((task) => task.id) });
      if (created[0]) focusAfterCreate.current = { id: created[0].id, field: 'title', from: sel };
      toast(`${t('grid.pasted')} ${created.length}`);
    } catch {
      toast(t('common.errorGeneric'), 'error');
    }
  };

  const travelHistory = async (redo = false) => {
    if (!canEdit || busy || historyBusy.current) return;
    const from = redo ? redoStack : undoStack;
    const to = redo ? undoStack : redoStack;
    const entry = from.current[from.current.length - 1];
    if (!entry) return;
    historyBusy.current = true;
    try {
      const values = new Map(tasks.map(task => [task.id, {...toRowValues(task), ...pending[task.id]}]));
      const inverse = inverseGridEntry(entry, values);
      if (entry.kind === 'update' && !(await commitUpdates(entry.patches, false))) return;
      if (entry.kind === 'create') {
        await deleteTasks.mutateAsync(entry.ids);
        ownChange.current = { kind: 'removed', at: timesLoaded() };
      }
      if (entry.kind === 'delete') {
        await restoreTasks.mutateAsync(entry.ids);
        if (entry.ids[0]) focusAfterCreate.current = { id: entry.ids[0], field: columns[sel?.c ?? 0]?.field ?? 'title', from: sel };
      }
      from.current.pop();
      to.current.push(inverse);
      setUndoDepth(undoStack.current.length); setRedoDepth(redoStack.current.length);
      toast(redo ? (lang === 'th' ? 'ทำซ้ำแล้ว' : 'Redone') : t('grid.undone'));
    } catch { toast(t('common.errorGeneric'), 'error'); }
    finally { historyBusy.current = false; }
  };
  const undo = () => travelHistory();

  const insertRows = async (position: 'above' | 'below', count = 1) => {
    if (!canEdit || busy || actionBusy.current || !bounds) return;
    const anchor = rows[position === 'above' ? bounds.top : bounds.bottom];
    if (!anchor) return;
    actionBusy.current = true;
    try {
      const created = await insertTaskRows.mutateAsync({anchorId: anchor.task.id, position, count});
      pushUndo({kind: 'create', ids: created.map(task => task.id)});
      setSearch('');
      if (created[0]) focusAfterCreate.current = {id: created[0].id, field:'title', from: sel};
    } catch { toast(t('common.errorGeneric'), 'error'); }
    finally { actionBusy.current = false; }
  };

  /**
   * Turn a typed row into a session, the way a divider works in a spreadsheet.
   * The row supplies the name, the venue and the times; the rows under it that
   * belong to the same group follow it into the new session, and the row itself
   * is used up. Adding a session no longer means leaving the sheet.
   */
  const rowToSession = async () => {
    if (!canEdit || busy || actionBusy.current || !sel) return;
    const row = rows[sel.r];
    if (!row) return;
    const title = row.values.title.trim();
    if (!title) {
      toast(t('grid.rowToSessionNeedsTitle'), 'error');
      return;
    }
    const currentSession = sessions.find((item) => item.id === row.values.session_id);
    const date = currentSession?.session_date ?? eventDate;
    // Rows are grouped, so everything that follows in the same band is contiguous
    const followers: GridRow[] = [];
    for (let index = sel.r + 1; index < rows.length; index += 1) {
      if (rows[index].groupKey !== row.groupKey) break;
      followers.push(rows[index]);
    }
    actionBusy.current = true;
    try {
      const created = await createSession.mutateAsync({
        title,
        session_date: date,
        location: row.values.work_location || row.values.setup_location || '',
        start_time: combineDateTime(date, row.values.start_time || null),
        end_time: combineDateTime(date, row.values.completion_time || null),
        time_note: '',
        note: '',
        sort_order: nextOrderOnDay(sessions, date)
      });
      if (followers.length > 0) {
        await updateTasks.mutateAsync(
          followers.map((follower) => ({ id: follower.task.id, session_id: created.id }))
        );
      }
      await deleteTasks.mutateAsync([row.task.id]);
      ownChange.current = { kind: 'removed', at: timesLoaded() };
      toast(
        followers.length > 0
          ? `${t('grid.sessionCreated')} · ${followers.length} ${t('grid.rowsMovedIn')}`
          : t('grid.sessionCreated')
      );
    } catch {
      toast(t('common.errorGeneric'), 'error');
    } finally {
      actionBusy.current = false;
    }
  };

  /**
   * Drop a block of rows at a new place in the sheet. Rows read in session, then
   * department, then their own order, so a row that lands in another group joins
   * that group; the whole group is then renumbered from the top.
   */
  const moveRowsTo = async (from: { top: number; bottom: number }, toIndex: number, below: boolean) => {
    if (!canEdit || busy || actionBusy.current) return;
    const target = rows[toIndex];
    const moving = rows.slice(from.top, from.bottom + 1);
    if (!target || moving.length === 0) return;
    if (toIndex >= from.top && toIndex <= from.bottom) return;

    const sessionId = target.values.session_id;
    const departmentId = target.values.department_id;
    const movingIds = new Set(moving.map((row) => row.task.id));
    const group = rows.filter(
      (row) =>
        !movingIds.has(row.task.id) &&
        row.values.session_id === sessionId &&
        row.values.department_id === departmentId
    );
    const anchor = group.findIndex((row) => row.task.id === target.task.id);
    const insertAt = anchor === -1 ? group.length : anchor + (below ? 1 : 0);
    const ordered = [...group.slice(0, insertAt), ...moving, ...group.slice(insertAt)];

    const patches: TaskPatch[] = [];
    ordered.forEach((row, order) => {
      const moved = movingIds.has(row.task.id);
      const groupChanged = moved && (row.values.session_id !== sessionId || row.values.department_id !== departmentId);
      if (row.task.sort_order === order && !groupChanged) return;
      patches.push({
        id: row.task.id,
        sort_order: order,
        ...(groupChanged ? { session_id: sessionId || null, department_id: departmentId } : {})
      });
    });
    if (patches.length === 0) return;

    actionBusy.current = true;
    try {
      await updateTasks.mutateAsync(patches);
      toast(`${t('grid.rowsReordered')} · ${moving.length}`);
    } catch {
      setSaveFailed(true);
      toast(t('common.errorGeneric'), 'error');
    } finally {
      actionBusy.current = false;
    }
  };

  /**
   * Replace text across the sheet, or just inside the selection. Only the free
   * text columns are touched: a department, a status or a time is chosen from a
   * list, so replacing inside them would only ever produce an invalid cell.
   */
  const replaceAll = async () => {
    if (!canEdit || busy || !findText) return;
    const scopeRows = replaceInSelection && bounds ? rows.slice(bounds.top, bounds.bottom + 1) : rows;
    const scopeColumns = columns.filter((column, index) =>
      column.type === 'text' && (!replaceInSelection || !bounds || (index >= bounds.left && index <= bounds.right))
    );
    const needle = matchCase ? findText : findText.toLocaleLowerCase();
    const changes: Array<{ id: string; values: Partial<RowValues> }> = [];
    for (const row of scopeRows) {
      const values: Partial<RowValues> = {};
      for (const column of scopeColumns) {
        const value = row.values[column.field];
        if (!value) continue;
        const hay = matchCase ? value : value.toLocaleLowerCase();
        if (!hay.includes(needle)) continue;
        values[column.field] = replaceEvery(value, findText, replaceText, matchCase);
      }
      if (Object.keys(values).length > 0) changes.push({ id: row.task.id, values });
    }
    if (changes.length === 0) {
      toast(t('grid.noMatches'), 'error');
      return;
    }
    const cells = changes.reduce((total, change) => total + Object.keys(change.values).length, 0);
    if (await commitUpdates(changes)) toast(`${cells} ${t('grid.replacedCount')}`);
  };

  const copyCells = async () => {
    const text = toClipboardTable(selectionAsTable());
    if (!text) return;
    try { await navigator.clipboard.writeText(text); stashSelectedTasks(); toast(t('grid.copied')); }
    catch { toast(lang === 'th' ? 'กด Ctrl+C เพื่อคัดลอกเซลล์ที่เลือก' : 'Press Ctrl+C to copy the selected cells.', 'error'); }
  };
  const pasteCells = async () => {
    try { const text = await navigator.clipboard.readText(); if (text) await applyTable(parseClipboardTable(text)); }
    catch { toast(lang === 'th' ? 'กด Ctrl+V เพื่อวางที่เซลล์ที่เลือก' : 'Press Ctrl+V to paste into the selection.', 'error'); }
  };
  const openContext = (event: React.MouseEvent, r: number, c: number, wholeRow = false) => {
    event.preventDefault(); event.stopPropagation();
    if (busy) return;
    const x = event.clientX, y = event.clientY;
    if (editing) return;
    if (wholeRow && sel && bounds && r >= bounds.top && r <= bounds.bottom) setSel({...sel,c:0,c2:columns.length-1});
    else if (!inSelection(r,c)) setSel({r,c:wholeRow ? 0:c,r2:r,c2:wholeRow ? columns.length-1:c});
    dragMode.current = 'none';
    setContext({x,y});
  };
  const openKeyboardMenu = () => {
    if (!sel) return;
    const rect = containerRef.current?.querySelector(`[data-cell="${sel.r}-${sel.c}"]`)?.getBoundingClientRect();
    if (rect) setContext({x:rect.left+12, y:rect.bottom});
  };
  const closeContext = () => { setContext(null); containerRef.current?.focus(); };

  // ---------- keyboard ----------

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (editing || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229 || context) return;
    if (event.key === 'Escape' && (columnMenuOpen || helpOpen || replaceOpen || document.querySelector('[role="dialog"], [role="menu"]'))) return;
    const mod = event.ctrlKey || event.metaKey;
    const key = event.key;
    if (key === 'ContextMenu' || (event.shiftKey && key === 'F10')) { event.preventDefault(); openKeyboardMenu(); return; }
    if (mod && key.toLowerCase() === 'f') { event.preventDefault(); searchRef.current?.focus(); return; }
    if (mod && key === '/') { event.preventDefault(); setHelpOpen(open => !open); return; }
    if (mod && key.toLowerCase() === 'h') { event.preventDefault(); setReplaceInSelection(!!bounds && bounds.top !== bounds.bottom); setReplaceOpen(true); return; }
    if (event.altKey && key === 'Enter' && sel && rows[sel.r]) { event.preventDefault(); onOpenTask(rows[sel.r].task); return; }
    if (mod && ['Home','End'].includes(key)) { event.preventDefault(); if (rows.length) selectCell(key === 'Home' ? 0 : rows.length-1, key === 'Home' ? 0 : columns.length-1, event.shiftKey); return; }
    if (event.shiftKey && key === ' ' && sel) { event.preventDefault(); setSel({...sel,c:0,c2:columns.length-1}); return; }
    if (mod && key === ' ' && sel) { event.preventDefault(); setSel({...sel,r:0,r2:rows.length-1}); return; }
    if (busy && (mod || ['Delete','Backspace'].includes(key))) { event.preventDefault(); return; }
    if (mod && event.altKey && ['ArrowUp','ArrowDown'].includes(key)) { event.preventDefault(); void insertRows(key === 'ArrowUp' ? 'above' : 'below'); return; }
    if (mod && event.altKey && key === 'Backspace') { event.preventDefault(); void removeRows(); return; }
    if (mod && key.toLowerCase() === 's') { event.preventDefault(); return; }
    if (mod && key.toLowerCase() === 'y') { event.preventDefault(); void travelHistory(true); return; }
    if (mod && event.shiftKey && key.toLowerCase() === 'd') { event.preventDefault(); void duplicateRows(); return; }

    if (mod && key.toLowerCase() === 'd') {
      event.preventDefault();
      void fillDown();
      return;
    }
    if (mod && key.toLowerCase() === 'z') {
      event.preventDefault();
      void travelHistory(event.shiftKey);
      return;
    }
    if (mod && key.toLowerCase() === 'a') {
      event.preventDefault();
      if (rows.length > 0) setSel({ r: 0, c: 0, r2: rows.length - 1, c2: columns.length - 1 });
      return;
    }
    // Leave copy, cut and paste to the clipboard handlers
    if (mod) return;

    switch (key) {
      case 'ArrowDown':
        event.preventDefault();
        move(1, 0, event.shiftKey);
        return;
      case 'ArrowUp':
        event.preventDefault();
        move(-1, 0, event.shiftKey);
        return;
      case 'ArrowLeft':
        event.preventDefault();
        move(0, -1, event.shiftKey);
        return;
      case 'ArrowRight':
        event.preventDefault();
        move(0, 1, event.shiftKey);
        return;
      case 'Tab':
        event.preventDefault();
        if (sel) {
          const c = sel.c + (event.shiftKey ? -1 : 1);
          selectCell(sel.r + (c < 0 ? -1 : c >= columns.length ? 1 : 0), (c + columns.length) % columns.length);
        } else selectCell(0, 0);
        return;
      case 'Home':
        event.preventDefault();
        if (sel) selectCell(sel.r, 0);
        return;
      case 'End':
        event.preventDefault();
        if (sel) selectCell(sel.r, columns.length - 1);
        return;
      case 'Enter':
      case 'F2':
        event.preventDefault();
        if (sel) startEdit(sel.r, sel.c);
        return;
      case 'Escape':
        if (sel) event.preventDefault();
        setSel(null);
        return;
      case 'Delete':
      case 'Backspace':
        event.preventDefault();
        void clearRange();
        return;
      default:
        if (canEdit && sel && key.length === 1 && !event.altKey) {
          event.preventDefault();
          startEdit(sel.r, sel.c, key);
        }
    }
  };

  /** The sheet as it is now, for a save that ends after a reload */
  const latest = useRef({ rows, columns, editing, selectCell, inSelection, fillIds });
  latest.current = { rows, columns, editing, selectCell, inSelection, fillIds };

  const commitEdit = async (raw: string, direction: 'down' | 'up' | 'right' | 'left' | 'stay' | 'fill') => {
    const cell = editing;
    setEditing(null);
    containerRef.current?.focus();
    if (!cell) return false;
    const column = columns[cell.c];
    const r = rows.findIndex((item) => item.task.id === cell.taskId);
    const row = rows[r];
    if (!column || !row) return false;

    const reopen = (selection: string, c = cell.c) => {
      editDraft.current = raw;
      setEditing({ ...cell, c, selection, initial: raw, version: ++editVersion.current });
    };
    /** Text that was not saved goes back into its cell, or into a message once the person has moved on */
    const giveBack = () => {
      const sheet = latest.current;
      const at = sheet.rows.findIndex((item) => item.task.id === cell.taskId);
      const c = sheet.columns.indexOf(column);
      if (at === -1 || c === -1 || (sheet.editing && sheet.editing !== cell) || typingElsewhere(containerRef.current)) {
        notSaved(column.type === 'select' ? null : raw);
        return;
      }
      // Drawn at once: a key pressed before the next drawing would start a new text in place of this one
      flushSync(() => {
        const block = direction === 'fill' && sheet.inSelection(at, c);
        if (!block) sheet.selectCell(at, c);
        reopen(JSON.stringify(block ? sheet.fillIds(at) : [cell.taskId]), c);
      });
    };

    const parsed = column.type === 'select' ? parseCellInput(column, raw) : column.type === 'time' ? normalizeTimeInput(raw) : raw;
    if (parsed === null) {
      toast(lang === 'th' ? 'ไม่มีตัวเลือกนี้ในรายการ' : 'Not in the list. Pick one of the options.', 'error');
      reopen(cell.selection);
      return false;
    }
    if (column.type === 'time' && raw.trim() && !parsed) {
      toast(lang === 'th' ? 'กรุณาใส่เวลา เช่น 09:30' : 'Enter a valid time, e.g. 09:30', 'error');
      reopen(cell.selection);
      return false;
    }
    if (direction === 'fill' && bounds && inSelection(r, cell.c)) {
      if (cell.selection !== JSON.stringify(fillIds(r))) {
        sheetChanged();
        giveBack();
        return false;
      }
      // Behind the save of the cell before this one, but for the jobs selected now: by its turn the person can be elsewhere
      const filled = await applyTable([[parsed]], true);
      if (!filled) giveBack();
      return filled;
    }

    const changed = parsed !== row.values[column.field];
    // Enter on the last row goes on in a new one
    const last = direction === 'down' && r === rows.length - 1;
    // The next cell can be typed in at once, while this one is still being saved
    if (direction === 'down' && !last) selectCell(r + 1, cell.c);
    if (direction === 'up') selectCell(r - 1, cell.c);
    if (direction === 'right') selectCell(cell.c === columns.length - 1 ? r + 1 : r, (cell.c + 1) % columns.length);
    if (direction === 'left') selectCell(cell.c === 0 ? r - 1 : r, cell.c === 0 ? columns.length - 1 : cell.c - 1);
    if (!changed) return true;
    const saving = commitUpdates([{ id: row.task.id, values: { [column.field]: parsed } }]);
    if (last && parsed.trim() !== '') void goOnBelow(row.values, cell.c);
    const saved = (await saving) === true;
    if (!saved) giveBack();
    return saved;
  };

  const cancelEdit = () => {
    setEditing(null);
    containerRef.current?.focus();
  };

  // ---------- render ----------

  const fillPreview = useMemo(() => {
    if (!fillTo || !bounds) return null;
    const axis = fillAxis(fillTo);
    if (!axis) return null;
    if (axis === 'down') return { top: bounds.bottom + 1, bottom: fillTo.r, left: bounds.left, right: bounds.right };
    if (axis === 'up') return { top: fillTo.r, bottom: bounds.top - 1, left: bounds.left, right: bounds.right };
    if (axis === 'right') return { top: bounds.top, bottom: bounds.bottom, left: bounds.right + 1, right: fillTo.c };
    return { top: bounds.top, bottom: bounds.bottom, left: fillTo.c, right: bounds.left - 1 };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fillTo, bounds]);
  const inFillPreview = (r: number, c: number) =>
    !!fillPreview && r >= fillPreview.top && r <= fillPreview.bottom && c >= fillPreview.left && c <= fillPreview.right;

  const selectedRowCount = bounds ? bounds.bottom - bounds.top + 1 : 0;

  const text = (th: string, en: string) => lang === 'th' ? th : en;
  const contextActions: ContextAction[] = [
    {label:text('แก้ไขเซลล์','Edit cell'), shortcut:'F2', disabled:!canEdit || busy, onSelect:()=>{if(sel) startEdit(sel.r,sel.c);}},
    {label:text('รายละเอียดงาน','Task details'), shortcut:'Alt+Enter', onSelect:()=>{if(sel && rows[sel.r]) onOpenTask(rows[sel.r].task);}},
    {label:text('คัดลอกเซลล์','Copy cells'), shortcut:'Ctrl+C', divider:true, onSelect:()=>void copyCells()},
    {label:text('วางในเซลล์','Paste cells'), shortcut:'Ctrl+V', disabled:!canEdit || busy, onSelect:()=>void pasteCells()},
    {label:text('ล้างข้อความในเซลล์','Clear cell contents'), shortcut:'Delete', disabled:!canEdit || busy, onSelect:()=>void clearRange()},
    {label:text('เติมค่าลงล่าง','Fill down'), shortcut:'Ctrl+D', disabled:!canEdit || busy, onSelect:()=>void fillDown()},
    {label:text('แทรกแถวด้านบน','Insert row above'), shortcut:'Ctrl+Alt+↑', divider:true, disabled:!canEdit || busy, onSelect:()=>void insertRows('above')},
    {label:text('แทรกแถวด้านล่าง','Insert row below'), shortcut:'Ctrl+Alt+↓', disabled:!canEdit || busy, onSelect:()=>void insertRows('below')},
    {label:text(`แทรก ${rowsToAdd} แถวด้านล่าง`,`Insert ${rowsToAdd} rows below`), disabled:!canEdit || busy, onSelect:()=>void insertRows('below',rowsToAdd)},
    {label:text('ทำสำเนาแถวที่เลือก','Duplicate selected rows'), shortcut:'Ctrl+Shift+D', disabled:!canEdit || busy, onSelect:()=>void duplicateRows()},
    {label:t('grid.rowToSession'), divider:true, disabled:!canEdit || busy || !sel, onSelect:()=>void rowToSession()},
    {label:t('grid.findReplace'), shortcut:'Ctrl+H', disabled:!canEdit || busy, onSelect:()=>{setReplaceInSelection(!!bounds && bounds.top !== bounds.bottom); setReplaceOpen(true);}},
    {label:text('ลบแถวที่เลือก','Delete selected rows'), shortcut:'Ctrl+Alt+⌫', danger:true, disabled:!canEdit || busy, onSelect:()=>void removeRows()},
    {label:text('ย้อนกลับ','Undo'), shortcut:'Ctrl+Z', divider:true, disabled:!canEdit || !undoDepth || busy, onSelect:()=>void undo()},
    {label:text('ทำซ้ำอีกครั้ง','Redo'), shortcut:'Ctrl+Y', disabled:!canEdit || !redoDepth || busy, onSelect:()=>void travelHistory(true)}
  ];

  const toolbarButton =
    'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-navy-700 disabled:opacity-40 disabled:hover:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-gold-300';

  return (
    <section ref={sectionRef} className={cn('overflow-hidden border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900', fullScreen ? 'fixed inset-0 z-[45] !mt-0 flex flex-col rounded-none [&>div:not([data-grid-scroll])]:shrink-0' : 'rounded-2xl')}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-slate-200 bg-gradient-to-r from-navy-50 to-white px-4 py-3 dark:border-slate-700 dark:from-slate-800 dark:to-slate-900">
        <span className="rounded-xl bg-navy-800 p-2 text-gold-300 dark:bg-navy-700"><Table2 className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1 basis-40"><h3 className="text-base font-bold">{lang === 'th' ? 'ตารางลงงาน' : 'Task worksheet'}</h3><p className="text-xs text-slate-500 dark:text-slate-400 max-sm:hidden">{lang === 'th' ? 'แก้ไขในเซลล์ • วางจาก Google Sheets • บันทึกอัตโนมัติ' : 'Edit cells · Paste from Google Sheets · Auto-save'}</p></div>
        <span role="status" className={cn('flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold', saveFailed ? 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300' : 'bg-white text-emerald-700 dark:bg-slate-800 dark:text-emerald-300')}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
          {busy ? (lang === 'th' ? 'กำลังบันทึก…' : 'Saving…') : saveFailed ? (lang === 'th' ? 'บันทึกไม่สำเร็จ โปรดลองอีกครั้ง' : 'Save failed. Please retry.') : (lang === 'th' ? 'บันทึกครบแล้ว' : 'All changes saved')}
        </span>
      </div>
      <div className="flex flex-wrap gap-2 border-b border-slate-100 p-3 dark:border-slate-800">
        <label className="flex min-w-48 flex-1 items-center gap-2 rounded-xl border border-slate-200 px-3 dark:border-slate-700"><Search className="h-4 w-4 text-slate-400" /><input ref={searchRef} aria-label={lang === 'th' ? 'ค้นหาในตาราง' : 'Search worksheet'} placeholder={lang === 'th' ? 'ค้นหางาน ผู้รับผิดชอบ สถานที่…' : 'Search tasks, people, locations…'} value={search} onChange={event => setSearch(event.target.value)} className="w-full bg-transparent py-2 text-sm outline-none" /></label>
        <select aria-label={t('common.department')} value={departmentFilter} onChange={event => setDepartmentFilter(event.target.value)} className="rounded-xl border border-slate-200 bg-transparent p-2 text-sm dark:border-slate-700"><option value="">{lang === 'th' ? 'ทุกแผนก' : 'All departments'}</option>{departments.map(dept => <option key={dept.id} value={dept.id}>{deptName(dept)}</option>)}</select>
        <select aria-label={t('sessions.title')} value={sessionFilter} onChange={event => setSessionFilter(event.target.value)} className="max-w-64 rounded-xl border border-slate-200 bg-transparent p-2 text-sm dark:border-slate-700"><option value="all">{lang === 'th' ? 'ทุก session' : 'All sessions'}</option><option value="">{t('sessions.whole')}</option>{sessions.map(session => <option key={session.id} value={session.id}>{sessionLabel(session)}</option>)}</select>
        {layout === 'list' && <button type="button" onClick={() => setComfortable(value => !value)} className={toolbarButton}>{comfortable ? (lang === 'th' ? 'แถวกระชับ' : 'Compact rows') : (lang === 'th' ? 'แถวอ่านง่าย' : 'Comfortable rows')}</button>}
        <Segmented<GridLayout>
          size="sm"
          label={t('events.viewMode')}
          value={layout}
          onChange={setLayout}
          options={[
            { value: 'board', label: t('grid.boardLayout'), icon: LayoutGrid },
            { value: 'list', label: text('รายละเอียดทั้งหมด', 'All details'), icon: List, title: text('ทุกคอลัมน์ในตารางเดียว', 'Every column in one table') }
          ]}
          className="shrink-0 self-center"
        />
        <button type="button" className={toolbarButton} aria-pressed={fullScreen} onClick={() => setFullScreen((value) => !value)}>
          {fullScreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          {fullScreen ? text('ออกจากเต็มจอ', 'Exit full screen') : text('เต็มจอ', 'Full screen')}
        </button>
      </div>

      {layout === 'board' ? (
        <TaskBoardGrid
          eventId={eventId}
          eventDate={eventDate}
          tasks={savedTasks}
          departments={departments}
          sessions={sessions}
          canEdit={canEdit}
          search={search}
          departmentFilter={departmentFilter}
          sessionFilter={sessionFilter}
          onOpenTask={onOpenTask}
          onEditTask={onEditTask}
          onAddSession={onAddSession}
          renderSessionTools={renderSessionTools}
          fullScreen={fullScreen}
          onEscapeBlockedChange={setBoardEscapeBlocked}
          onSelectionChange={setBoardHasSelection}
          clearSelectionSignal={clearSelectionSignal}
        />
      ) : (
      <>
      {/* Toolbar. Sticky, so the actions stay in reach down a long worksheet. */}
      <div className="sticky top-0 z-20 flex flex-wrap items-center gap-1.5 border-b border-slate-100 bg-white/95 p-2 backdrop-blur supports-[backdrop-filter]:bg-white/80 dark:border-slate-800 dark:bg-slate-900/95 dark:supports-[backdrop-filter]:bg-slate-900/80">
        {canEdit && (
          <>
            <button className={toolbarButton} onClick={() => void addRows(1)} disabled={busy}>
              <Plus className="h-3.5 w-3.5" /> {t('grid.addRow')}
            </button>
            {onAddSession && (
              <button className={toolbarButton} onClick={onAddSession} disabled={busy}>
                <Layers className="h-3.5 w-3.5" /> {t('grid.addSession')}
              </button>
            )}
            <button
              className={toolbarButton}
              onClick={() => void rowToSession()}
              disabled={!sel || busy}
              title={t('grid.rowToSessionHint')}
            >
              <Layers className="h-3.5 w-3.5" /> {t('grid.rowToSession')}
            </button>
            <button className={toolbarButton} onClick={() => void duplicateRows()} disabled={!bounds || busy}>
              <CopyPlus className="h-3.5 w-3.5" /> {t('grid.duplicateRow')}
              {selectedRowCount > 1 && <span className="text-slate-500 dark:text-slate-400">({selectedRowCount})</span>}
            </button>
            <button className={toolbarButton} onClick={() => void fillDown()} disabled={!bounds || busy}>
              <ArrowDownToLine className="h-3.5 w-3.5" /> {t('grid.fillDown')}
            </button>
          </>
        )}
        <button
          className={toolbarButton}
          disabled={!bounds || busy}
          onClick={async () => {
            const table = selectionAsTable();
            const count = stashSelectedTasks();
            if (table.length > 0) {
              try {
                await navigator.clipboard.writeText(toClipboardTable(table));
              } catch {
                // Clipboard permission can be denied; the in app copy still worked
              }
            }
            if (count > 0) toast(`${t('grid.copied')} ${count}`);
          }}
        >
          <Copy className="h-3.5 w-3.5" /> {t('grid.copy')}
        </button>
        {canEdit && clipboard && (
          <button className={toolbarButton} onClick={() => void pasteCopiedTasks()}>
            <ClipboardPaste className="h-3.5 w-3.5" /> {t('grid.pasteCopied')} ({clipboard.items.length})
          </button>
        )}
        {canEdit && (
          <button
            className={cn(toolbarButton, 'hover:!text-red-600')}
            onClick={() => void removeRows()}
            disabled={!bounds || busy}
          >
            <Trash2 className="h-3.5 w-3.5" /> {t('common.delete')}
          </button>
        )}
        {canEdit && <><input aria-label={lang === 'th' ? 'จำนวนแถวที่จะเพิ่ม' : 'Rows to add'} type="number" min={1} max={100} value={rowsToAdd} onChange={event => setRowsToAdd(Math.max(1, Math.min(100, Math.floor(Number(event.target.value)) || 1)))} className="w-14 rounded-lg border border-slate-200 bg-transparent px-2 py-1 text-xs dark:border-slate-700" /><button className={toolbarButton} disabled={busy} onClick={() => void addRows(rowsToAdd)}>{lang === 'th' ? `เพิ่ม ${rowsToAdd} แถว` : `Add ${rowsToAdd} rows`}</button></>}
        {canEdit && (
          <button className={toolbarButton} onClick={() => void undo()} disabled={undoDepth === 0 || busy}>
            <Undo2 className="h-3.5 w-3.5" /> {t('grid.undo')}
          </button>
        )}

        {canEdit && <button className={toolbarButton} disabled={!redoDepth || busy} onClick={() => void travelHistory(true)}><Redo2 className="h-3.5 w-3.5" />{lang === 'th' ? 'ทำซ้ำอีกครั้ง' : 'Redo'}</button>}
        {canEdit && (
          <button
            className={cn(toolbarButton, replaceOpen && 'border-navy-500 text-navy-700 dark:border-gold-400')}
            aria-expanded={replaceOpen}
            onClick={() => { setReplaceInSelection(!!bounds && bounds.top !== bounds.bottom); setReplaceOpen(open => !open); }}
          >
            <Replace className="h-3.5 w-3.5" /> {t('grid.findReplace')}
          </button>
        )}
        <button className={toolbarButton} disabled={!sel || busy} onClick={openKeyboardMenu}><MoreHorizontal className="h-4 w-4" />{lang === 'th' ? 'แอคชั่น' : 'Actions'}</button>
        <div className="ml-auto flex items-center gap-1.5">
          <div className="relative">
            {columnMenuOpen && <div className="fixed inset-0 z-20" onClick={() => setColumnMenuOpen(false)} />}
            <button
              className={cn(toolbarButton, columnMenuOpen && 'relative z-30')}
              onClick={() => setColumnMenuOpen((open) => !open)}
            >
              <Columns3 className="h-3.5 w-3.5" /> {t('grid.columns')}
            </button>
            {columnMenuOpen && (
              <>
                <div className="absolute right-0 z-30 mt-1 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  {COLUMNS.map((column) => {
                    const visible = column.fixed || !hiddenColumns.includes(column.field);
                    return (
                      <button
                        key={column.field}
                        disabled={column.fixed}
                        onClick={() =>
                          setHiddenColumns((prev) =>
                            prev.includes(column.field)
                              ? prev.filter((field) => field !== column.field)
                              : [...prev, column.field]
                          )
                        }
                        className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <span
                          className={cn(
                            'flex h-4 w-4 shrink-0 items-center justify-center rounded border',
                            visible
                              ? 'border-navy-700 bg-navy-700 text-white dark:border-gold-400 dark:bg-gold-400 dark:text-navy-900'
                              : 'border-slate-300 dark:border-slate-600'
                          )}
                        >
                          {visible && <Check className="h-3 w-3" />}
                        </span>
                        {t(column.labelKey)}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
          <div className="relative">
            {helpOpen && <div className="fixed inset-0 z-20" onClick={() => setHelpOpen(false)} />}
            <button
              className={cn(toolbarButton, helpOpen && 'relative z-30')}
              onClick={() => setHelpOpen((open) => !open)}
            >
              <Keyboard className="h-3.5 w-3.5" /> {t('grid.shortcuts')}
            </button>
            {helpOpen && (
              <>
                <div className="absolute right-0 z-30 mt-1 w-72 space-y-1 rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-600 shadow-xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                  <p className="font-semibold text-slate-800 dark:text-slate-100">{t('grid.shortcuts')}</p>
                  <p>{t('grid.helpNavigate')}</p>
                  <p>{t('grid.helpEdit')}</p>
                  <p>{t('grid.helpCopy')}</p>
                  <p>{t('grid.helpFill')}</p>
                  <p>{t('grid.helpPasteRows')}</p>
                  <p>{t('grid.helpUndo')} · Ctrl+Y / Ctrl+Shift+Z: Redo</p>
                  <p>Shift+Space: {lang === 'th' ? 'เลือกแถว' : 'Select rows'} · Ctrl+Space: {lang === 'th' ? 'เลือกคอลัมน์' : 'Select column'}</p>
                  <p>Ctrl+Enter: {lang === 'th' ? 'ใส่ค่าเดียวกันในเซลล์ที่เลือก' : 'Apply typed value to selected cells'}</p>
                  <p>Ctrl+Alt+↑ / ↓: {lang === 'th' ? 'แทรกแถวบน / ล่าง' : 'Insert row above / below'}</p>
                  <p>Ctrl+Shift+D: {lang === 'th' ? 'ทำสำเนาแถว' : 'Duplicate rows'}</p>
                  <p>Ctrl+Alt+Backspace: {lang === 'th' ? 'ลบแถว' : 'Delete rows'}</p>
                  <p>Ctrl+Home / End: {lang === 'th' ? 'ไปต้น / ท้ายตาราง' : 'First / last cell'}</p>
                  <p>Alt+Enter: {lang === 'th' ? 'รายละเอียดงาน' : 'Task details'} · Shift+F10: {lang === 'th' ? 'เมนูแอคชั่น' : 'Actions menu'}</p>
                  <p>Ctrl+F: {lang === 'th' ? 'ค้นหาในตาราง' : 'Search worksheet'} · Ctrl+H: {t('grid.findReplace')}</p>
                  <p>{lang === 'th' ? 'คลิกหัวคอลัมน์เพื่อเลือกทั้งคอลัมน์ คลิกช่อง # มุมซ้ายบนเพื่อเลือกทุกเซลล์' : 'Click a column header to select the column, click the # corner to select every cell'}</p>
                  <p>{lang === 'th' ? 'ลากหมายเลขแถวเพื่อย้ายแถว (ปิดการค้นหาก่อน)' : 'Drag a row by its number to move it (clear the search first)'}</p>
                  <p>{t('grid.sessionColours')}</p>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {canEdit && replaceOpen && (
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60">
          <input
            autoFocus
            value={findText}
            onChange={(event) => setFindText(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void replaceAll(); } }}
            placeholder={t('grid.findWhat')}
            aria-label={t('grid.findWhat')}
            className="w-44 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-navy-500 dark:border-slate-700 dark:bg-slate-900"
          />
          <input
            value={replaceText}
            onChange={(event) => setReplaceText(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void replaceAll(); } }}
            placeholder={t('grid.replaceWith')}
            aria-label={t('grid.replaceWith')}
            className="w-44 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-navy-500 dark:border-slate-700 dark:bg-slate-900"
          />
          <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
            <input type="checkbox" checked={matchCase} onChange={(event) => setMatchCase(event.target.checked)} className="h-3.5 w-3.5" />
            {t('grid.matchCase')}
          </label>
          <label className={cn('flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300', !bounds && 'opacity-40')}>
            <input
              type="checkbox"
              disabled={!bounds}
              checked={replaceInSelection && !!bounds}
              onChange={(event) => setReplaceInSelection(event.target.checked)}
              className="h-3.5 w-3.5"
            />
            {t('grid.onlySelection')}
          </label>
          <button className={toolbarButton} disabled={!findText || busy} onClick={() => void replaceAll()}>
            <Replace className="h-3.5 w-3.5" /> {t('grid.replaceAll')}
          </button>
          <button
            className={cn(toolbarButton, 'ml-auto')}
            onClick={() => { setReplaceOpen(false); containerRef.current?.focus(); }}
            aria-label={t('common.close')}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="flex min-h-11 items-center gap-3 border-y border-slate-200 bg-slate-50 px-3 text-sm dark:border-slate-700 dark:bg-slate-800">
        <span className="w-14 shrink-0 border-r border-slate-200 font-mono text-xs font-bold text-teal-700">{sel ? `${String.fromCharCode(65 + sel.c)}${sel.r + 1}` : '—'}</span>
        <span className="min-w-0 flex-1 truncate text-slate-600 dark:text-slate-300">{sel && rows[sel.r] && columns[sel.c] ? displayValue(rows[sel.r], columns[sel.c]) || (lang === 'th' ? 'เซลล์ว่าง' : 'Empty cell') : (lang === 'th' ? 'เลือกเซลล์แล้วพิมพ์ หรือดับเบิลคลิกเพื่อแก้ไข' : 'Select a cell and type, or double-click to edit')}</span>
        {sel && canEdit && <button className={toolbarButton} onClick={() => startEdit(sel.r, sel.c)}><Pencil className="h-3 w-3" />{t('common.edit')}</button>}
      </div>
      {/* Grid */}
      {rows.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm italic text-slate-500 dark:text-slate-400">{t('tasks.noTasks')}</p>
      ) : (
        <div
          ref={containerRef}
          tabIndex={0}
          onKeyDown={onKeyDown}
          onCopy={handleCopy}
          onCut={handleCut}
          onPaste={handlePaste}
          aria-label={lang === 'th' ? 'ตารางลงงาน ใช้ปุ่มลูกศรเพื่อเลื่อนเซลล์' : 'Task worksheet. Use arrow keys to navigate cells.'}
          data-grid-scroll
          className={cn('overflow-auto outline-none', fullScreen ? 'min-h-0 flex-1' : 'max-h-[calc(100vh-12rem)]', comfortable && '[&_[data-cell]>div]:min-h-[44px]')}
        >
          <table role="grid" aria-readonly={!canEdit} className="w-max min-w-full select-none border-separate border-spacing-0 text-[13px]">
            <colgroup>
              <col style={{ width: 46 }} />
              {columns.map((column) => (
                <col key={column.field} style={{ width: column.width }} />
              ))}
              <col style={{ width: 44 }} />
            </colgroup>
            <thead>
              <tr>
                <th
                  onClick={() => { containerRef.current?.focus(); if (rows.length) setSel({ r: 0, c: 0, r2: rows.length - 1, c2: columns.length - 1 }); }}
                  title={t('grid.selectAllCells')}
                  className="sticky left-0 top-0 z-20 cursor-pointer border-b border-r border-slate-200 bg-slate-100 px-1 py-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:bg-navy-100 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-navy-900"
                >
                  #
                </th>
                {columns.map((column, index) => {
                  const columnSelected = !!bounds && bounds.top === 0 && bounds.bottom === rows.length - 1 && index >= bounds.left && index <= bounds.right;
                  return (
                    <th
                      key={column.field}
                      onClick={(event) => {
                        containerRef.current?.focus();
                        if (rows.length === 0) return;
                        // Shift widens the block of columns, exactly like a spreadsheet
                        setSel((previous) =>
                          event.shiftKey && previous
                            ? { ...previous, r: 0, r2: rows.length - 1, c2: index }
                            : { r: 0, c: index, r2: rows.length - 1, c2: index }
                        );
                      }}
                      title={t('grid.selectColumn')}
                      className={cn(
                        'sticky top-0 cursor-pointer border-b border-r border-slate-200 px-2 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500 hover:bg-navy-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-navy-900',
                        columnSelected ? 'bg-navy-100 text-navy-800 dark:bg-navy-800 dark:text-gold-300' : 'bg-slate-100 dark:bg-slate-800',
                        index === 0 ? 'left-[46px] z-20' : 'z-10'
                      )}
                    >
                      <span className="mr-2 text-[10px] font-normal text-slate-500 dark:text-slate-400">{String.fromCharCode(65 + index)}</span>{t(column.labelKey)}
                    </th>
                  );
                })}
                <th className="sticky top-0 z-10 border-b border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row, r) => (
                <Fragment key={row.task.id}>
                  {(() => {
                    const band = bands.get(r);
                    if (!band) return null;
                    return (
                      <tr>
                        <td
                          colSpan={columns.length + 2}
                          className="border-b border-slate-200 bg-[color:var(--band-tint)] p-0 text-[11px] font-extrabold uppercase tracking-wide dark:border-slate-700 dark:bg-[color:var(--band-tint-dark)]"
                          style={
                            {
                              '--band-tint': lightenColor(band.color, 0.88),
                              '--band-tint-dark': darkenColor(band.color, 0.34),
                              '--band-ink': darkenColor(band.color, 0.72),
                              '--band-ink-dark': lightenColor(band.color, 0.6),
                              borderLeft: `4px solid ${band.color}`
                            } as React.CSSProperties
                          }
                        >
                          <div className="sticky left-0 flex items-center gap-2 px-3 py-1.5 text-[color:var(--band-ink)] dark:text-[color:var(--band-ink-dark)]">
                            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: band.color }} />
                            {band.label}
                            {band.session?.is_hidden && (
                              <span
                                title={t('sessions.hiddenHint')}
                                className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-1.5 py-0.5 text-[0.65rem] text-amber-800 dark:bg-amber-900/60 dark:text-amber-200"
                              >
                                <EyeOff className="h-3 w-3" /> {t('sessions.hiddenOnBoard')}
                              </span>
                            )}
                            {canEdit && band.session && renderSessionTools && (
                              <div className="ml-auto normal-case tracking-normal" onMouseDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
                                {renderSessionTools(band.session)}
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })()}
                  <tr
                    className={cn(
                      'group',
                      dragRows && r >= dragRows.top && r <= dragRows.bottom && 'opacity-40',
                      dropAt?.index === r && (dropAt.below
                        ? 'shadow-[inset_0_-3px_0_0_theme(colors.navy.600)]'
                        : 'shadow-[inset_0_3px_0_0_theme(colors.navy.600)]')
                    )}
                  >
                    <td
                      draggable={canEdit && !search.trim() && !busy}
                      onDragStart={(event) => {
                        // Dragging inside the selection moves the whole block
                        const block = bounds && r >= bounds.top && r <= bounds.bottom
                          ? { top: bounds.top, bottom: bounds.bottom }
                          : { top: r, bottom: r };
                        setDragRows(block);
                        setSel({ r: block.top, c: 0, r2: block.bottom, c2: columns.length - 1 });
                        event.dataTransfer.effectAllowed = 'move';
                        event.dataTransfer.setData('text/plain', String(r));
                      }}
                      onDragOver={(event) => {
                        if (!dragRows) return;
                        event.preventDefault();
                        event.dataTransfer.dropEffect = 'move';
                        const box = event.currentTarget.getBoundingClientRect();
                        setDropAt({ index: r, below: event.clientY > box.top + box.height / 2 });
                      }}
                      onDrop={(event) => {
                        event.preventDefault();
                        const block = dragRows;
                        const below = dropAt?.index === r ? dropAt.below : false;
                        setDragRows(null);
                        setDropAt(null);
                        if (block) void moveRowsTo(block, r, below);
                      }}
                      onDragEnd={() => { setDragRows(null); setDropAt(null); }}
                      onContextMenu={event => openContext(event, r, 0, true)}
                      onClick={event => { containerRef.current?.focus(); setSel(previous => ({r: event.shiftKey && previous ? previous.r : r,c:0,r2:r,c2:columns.length-1})); }}
                      title={canEdit && !search.trim() ? t('grid.dragRowHint') : undefined}
                      className={cn(
                        'group/num sticky left-0 z-[2] border-b border-r border-slate-100 px-1 py-0 text-center text-[11px] font-bold dark:border-slate-800',
                        canEdit && !search.trim() ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
                        bounds && r >= bounds.top && r <= bounds.bottom
                          ? 'bg-navy-100 text-navy-700 dark:bg-navy-800 dark:text-gold-300'
                          : 'bg-slate-50 text-slate-500 dark:text-slate-400 dark:bg-slate-800'
                      )}
                      // The session colour runs down the edge of every row it owns
                      style={{ boxShadow: `inset 3px 0 0 0 ${rowColor(row)}` }}
                    >
                      <span className="flex items-center justify-center gap-0.5">
                        {canEdit && !search.trim() && (
                          <GripVertical className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover/num:opacity-60" />
                        )}
                        {r + 1}
                      </span>
                    </td>
                    {columns.map((column, c) => {
                      const selected = inSelection(r, c);
                      const isEditing = !!editing && editing.taskId === row.task.id && editing.c === c;
                      const active = editing ? isEditing : !!sel && sel.r === r && sel.c === c;
                      const isFillCorner = !!bounds && r === bounds.bottom && c === bounds.right;
                      const frozen = c === 0;
                      return (
                        <td
                          key={column.field}
                          role="gridcell"
                          aria-selected={selected}
                          aria-label={`${t(column.labelKey)} ${r + 1}: ${displayValue(row, column)}`}
                          data-cell={`${r}-${c}`}
                          onContextMenu={event => openContext(event, r, c)}
                          onMouseDown={(event) => {
                            if (event.button !== 0) return;
                            if (isEditing) return;
                            containerRef.current?.focus();
                            dragMode.current = 'select';
                            selectCell(r, c, event.shiftKey);
                          }}
                          onMouseEnter={() => {
                            if (dragMode.current === 'select') selectCell(r, c, true);
                            if (dragMode.current === 'fill') setFillTo({ r, c });
                          }}
                          onDoubleClick={() => startEdit(r, c)}
                          className={cn(
                            'border-b border-r border-slate-100 p-0 align-middle dark:border-slate-800',
                            // The first column is frozen, so it needs a solid backdrop
                            frozen ? 'sticky left-[46px] bg-white dark:bg-slate-900' : 'relative',
                            isEditing ? 'z-30' : active ? 'z-[3]' : frozen ? 'z-[2]' : '',
                            active && 'outline outline-2 -outline-offset-2 outline-navy-600 dark:outline-gold-400'
                          )}
                        >
                          {isEditing ? (
                            <CellEditor
                              key={editing?.version ?? 0}
                              onContextMenu={(event, raw) => {
                                event.preventDefault(); event.stopPropagation();
                                const x = event.clientX, y = event.clientY;
                                void commitEdit(raw, 'stay').then(saved => { if (saved) setContext({x,y}); });
                              }}
                              column={column}
                              value={row.values[column.field]}
                              initial={editing?.initial ?? null}
                              options={choicesFor(column.field)}
                              onDraft={(draft) => { editDraft.current = draft; }}
                              onCommit={commitEdit}
                              onCancel={cancelEdit}
                              jobIndex={jobIndex}
                              departmentId={row.values.department_id}
                            />
                          ) : (
                            <div
                              className={cn(
                                'flex h-[34px] items-center gap-1.5 truncate px-2',
                                column.type === 'time' && 'tabular-nums',
                                (column.field === 'title' || column.field === 'assigned_staff') && 'font-medium',
                                selected && 'bg-navy-100/70 dark:bg-navy-800/50',
                                inFillPreview(r, c) && 'bg-gold-100/70 dark:bg-gold-900/30'
                              )}
                            >
                              {column.type === 'select' && <ChevronDown className="order-last ml-auto h-3 w-3 shrink-0 text-slate-400" />}
                              {column.field === 'session_id' && (
                                <span
                                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: rowColor(row) }}
                                />
                              )}
                              {column.field === 'status' && (
                                <span
                                  className="h-2 w-2 shrink-0 rounded-full"
                                  style={{ backgroundColor: TASK_STATUS_DOTS[row.values.status as TaskStatus] }}
                                />
                              )}
                              <span
                                className={cn(
                                  'truncate',
                                  column.field === 'session_id' && !row.values.session_id && 'text-slate-500 dark:text-slate-400',
                                  !row.values[column.field] && column.type === 'text' && 'text-slate-300'
                                )}
                                title={displayValue(row, column) || undefined}
                              >
                                {displayValue(row, column)}
                              </span>
                            </div>
                          )}
                          {canEdit && isFillCorner && !isEditing && (
                            <span
                              data-fill-handle="true"
                              title={t('grid.fillHandle')}
                              onMouseDown={(event) => {
                                event.stopPropagation();
                                event.preventDefault();
                                dragMode.current = 'fill';
                                setFillTo({ r, c });
                              }}
                              className="absolute -bottom-[3px] -right-[3px] z-[2] h-2.5 w-2.5 cursor-crosshair rounded-[2px] border border-white bg-navy-600 dark:border-slate-900 dark:bg-gold-400"
                            />
                          )}
                        </td>
                      );
                    })}
                    <td onContextMenu={event => openContext(event, r, 0, true)} className="border-b border-slate-100 px-1 text-center dark:border-slate-800">
                      <button
                        onClick={() => (canEdit ? onEditTask(row.task) : onOpenTask(row.task))}
                        title={canEdit ? t('grid.openFullForm') : t('tasks.taskDetails')}
                        className="rounded-md p-1 text-slate-300 transition-colors hover:bg-slate-100 hover:text-navy-700 dark:hover:bg-slate-800 dark:hover:text-gold-300"
                      >
                        <Maximize2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {context && <ContextMenu x={context.x} y={context.y} title={`${selectedRowCount} ${lang === 'th' ? 'แถวที่เลือก' : 'rows selected'}`} actions={contextActions} onClose={closeContext} />}
      </>
      )}

      {/* Always in reach at the foot of a long sheet, so adding a session never
          means scrolling back to the top to find the button. */}
      {canEdit && (
        <div className="sticky bottom-0 z-20 flex flex-wrap items-center gap-2 border-t border-slate-200 bg-white/95 px-3 py-2 backdrop-blur supports-[backdrop-filter]:bg-white/80 dark:border-slate-700 dark:bg-slate-900/95 dark:supports-[backdrop-filter]:bg-slate-900/80">
          {layout === 'list' && (
            <button className={toolbarButton} onClick={() => void addRows(1)} disabled={busy}>
              <Plus className="h-3.5 w-3.5" /> {t('grid.addRow')}
            </button>
          )}
          {onAddSession && (
            <button className={toolbarButton} onClick={onAddSession} disabled={busy}>
              <Layers className="h-3.5 w-3.5" /> {t('grid.addSession')}
            </button>
          )}
          <span className="ml-auto text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {rows.length}/{tasks.length} {t('grid.tasksWord')}
          </span>
        </div>
      )}

      <p className="border-t border-slate-100 px-3 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
        {lang === 'th' ? 'คลิกขวาเพื่อเปิดแอคชั่น · ' : 'Right-click for actions · '}
        {layout === 'list' && (
          <>
            {lang === 'th' ? 'ลากเลขแถวเพื่อย้ายแถว · ' : 'Drag a row number to move it · '}
            <span className="mr-4 font-semibold text-teal-700 dark:text-teal-300">{rows.length}/{tasks.length} {t('grid.tasksWord')}{selectedRowCount > 0 && ` · ${selectedRowCount} ${lang === 'th' ? 'แถวที่เลือก' : 'rows selected'}`}</span>
            {t('grid.footerHint')}
          </>
        )}
        {layout === 'board' && t('grid.boardHint')}
      </p>
    </section>
  );
}

interface CellEditorProps {
  onContextMenu: (event: React.MouseEvent, raw: string) => void;
  column: ColumnDef;
  value: string;
  initial: string | null;
  options: Array<{ value: string; label: string; labels: string[] }>;
  /** Told of every change, in case the job is removed while its cell is being typed in */
  onDraft: (draft: string) => void;
  onCommit: (raw: string, direction: 'down' | 'up' | 'right' | 'left' | 'stay' | 'fill') => void;
  onCancel: () => void;
  /** Past jobs per department, suggested while a Title cell is typed in */
  jobIndex?: JobIndex;
  /** The row's department, whose past jobs are suggested */
  departmentId?: string;
}

function CellEditor({
  column, value, initial, options, onDraft, onCommit, onCancel, onContextMenu, jobIndex, departmentId
}: CellEditorProps) {
  const { t, lang } = useLanguage();
  const [draft, setDraft] = useState(initial ?? value);
  const [highlight, setHighlight] = useState(0);
  const listId = useId();
  const committed = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const searchable = column.type === 'select' && initial !== null;
  const matches = filterOptions(draft, options);
  const highlighted = matches[highlight];
  // Past jobs of the row's department, for the Title column only. Nothing is
  // picked until the arrow keys pick it, so Enter and Tab keep their meaning.
  const suggestible = column.field === 'title' && Boolean(jobIndex && departmentId);
  const jobSuggestions = useMemo(
    () => (suggestible && jobIndex && departmentId ? suggestJobs(jobIndex, departmentId, draft) : []),
    [suggestible, jobIndex, departmentId, draft]
  );
  const [jobPick, setJobPick] = useState(-1);
  const pickedJob = jobPick >= 0 ? jobSuggestions[jobPick] : undefined;

  useEffect(() => {
    listRef.current?.children[highlight]?.scrollIntoView({ block: 'nearest' });
  }, [highlight, draft]);

  // Start with the caret at the end so the first typed character is kept
  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    const end = input.value.length;
    input.setSelectionRange(end, end);
  }, []);

  const finish = (raw: string, direction: 'down' | 'up' | 'right' | 'left' | 'stay' | 'fill') => {
    if (committed.current) return;
    committed.current = true;
    onCommit(raw, direction);
  };

  const finishChoice = (direction: 'down' | 'up' | 'right' | 'left' | 'stay' | 'fill') => {
    if (column.field === 'session_id' && !draft.trim()) finish('', direction);
    else if (highlighted) finish(highlighted.value, direction);
    else if (!committed.current) { committed.current = true; onCancel(); }
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    event.stopPropagation();
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
    if (searchable && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault();
      setHighlight((index) => Math.max(0, Math.min(matches.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1))));
      return;
    }
    if (suggestible) {
      if (event.key === 'ArrowDown' && jobSuggestions.length > 0) {
        event.preventDefault();
        setJobPick((index) => Math.min(jobSuggestions.length - 1, index + 1));
        return;
      }
      if (event.key === 'ArrowUp' && jobPick >= 0) {
        event.preventDefault();
        setJobPick((index) => index - 1);
        return;
      }
      if (pickedJob && event.key === 'Enter') {
        event.preventDefault();
        finish(pickedJob, event.ctrlKey || event.metaKey ? 'fill' : event.shiftKey ? 'up' : 'down');
        return;
      }
      if (pickedJob && event.key === 'Tab') {
        event.preventDefault();
        finish(pickedJob, event.shiftKey ? 'left' : 'right');
        return;
      }
      // The first Escape only lets go of a picked suggestion
      if (pickedJob && event.key === 'Escape') {
        event.preventDefault();
        setJobPick(-1);
        return;
      }
    }
    const save = (direction: 'down' | 'up' | 'right' | 'left' | 'stay' | 'fill') => searchable ? finishChoice(direction) : finish(draft, direction);
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); save('stay'); return; }
    if (event.key === 'Enter') {
      event.preventDefault();
      save(event.ctrlKey || event.metaKey ? 'fill' : event.shiftKey ? 'up' : 'down');
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      save(event.shiftKey ? 'left' : 'right');
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      committed.current = true;
      onCancel();
    }
  };

  if (searchable) {
    return (
      <div className="relative">
        <input
          ref={inputRef}
          autoFocus
          role="combobox"
          aria-label={t(column.labelKey)}
          aria-autocomplete="list"
          aria-expanded={true}
          aria-controls={listId}
          aria-activedescendant={highlighted ? `${listId}-${highlight}` : undefined}
          value={draft}
          onChange={(event) => { setDraft(event.target.value); setHighlight(0); }}
          onContextMenu={event => {
            committed.current = true;
            const value = column.field === 'session_id' && !draft.trim() ? '' : highlighted?.value ?? draft;
            onContextMenu(event, value);
          }}
          onKeyDown={onKeyDown}
          onBlur={() => finishChoice('stay')}
          className="h-[34px] w-full border-0 bg-white px-2 text-[13px] text-slate-800 outline-none ring-2 ring-inset ring-navy-600 dark:bg-slate-900 dark:text-slate-100 dark:ring-gold-400"
        />
        <ul ref={listRef} id={listId} role="listbox" aria-label={t(column.labelKey)} className="absolute left-0 top-full z-40 max-h-60 min-w-full overflow-auto rounded-b-lg border border-slate-200 bg-white py-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
          {matches.map((option, index) => (
            <li
              key={option.value}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={highlight === index}
              onMouseDown={(event) => event.preventDefault()}
              onClick={(event) => { event.stopPropagation(); finish(option.value, 'stay'); }}
              className={cn('cursor-pointer px-3 py-2 text-sm', highlight === index ? 'bg-navy-100 text-navy-800 dark:bg-navy-800 dark:text-gold-300' : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800')}
            >
              {option.label}
            </li>
          ))}
          {matches.length === 0 && <li role="presentation" className="px-3 py-2 text-sm text-slate-500">{lang === 'th' ? 'ไม่มีตัวเลือกนี้ในรายการ' : 'No matching options'}</li>}
        </ul>
      </div>
    );
  }

  if (column.type === 'select') {
    return (
      <select
        aria-label={t(column.labelKey)}
        autoFocus
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
          finish(event.target.value, 'stay');
        }}
        onContextMenu={event => { committed.current = true; onContextMenu(event, draft); }}
        onKeyDown={onKeyDown}
        onBlur={() => finish(draft, 'stay')}
        className="h-[34px] w-full border-0 bg-white px-1.5 text-[13px] text-slate-800 outline-none ring-2 ring-inset ring-navy-600 dark:bg-slate-900 dark:text-slate-100 dark:ring-gold-400"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    );
  }

  const input = (
    <input
      ref={inputRef}
      aria-label={t(column.labelKey)}
      aria-autocomplete={suggestible ? 'list' : undefined}
      aria-expanded={suggestible ? jobSuggestions.length > 0 : undefined}
      aria-controls={suggestible && jobSuggestions.length > 0 ? listId : undefined}
      aria-activedescendant={pickedJob ? `${listId}-${jobPick}` : undefined}
      autoFocus
      value={draft}
      onChange={(event) => { setDraft(event.target.value); onDraft(event.target.value); setJobPick(-1); }}
      onContextMenu={event => { committed.current = true; onContextMenu(event, draft); }}
      onKeyDown={onKeyDown}
      onBlur={() => finish(draft, 'stay')}
      placeholder={column.type === 'time' ? 'HH:mm' : undefined}
      className="h-[34px] w-full border-0 bg-white px-2 text-[13px] text-slate-800 outline-none ring-2 ring-inset ring-navy-600 dark:bg-slate-900 dark:text-slate-100 dark:ring-gold-400"
    />
  );
  if (!suggestible) return input;
  return (
    <div className="relative">
      {input}
      <JobSuggestionList id={listId} suggestions={jobSuggestions} highlight={jobPick} onPick={(title) => finish(title, 'stay')} />
    </div>
  );
}
