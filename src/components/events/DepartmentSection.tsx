import { ContextMenu } from '../ui/ContextMenu';
import { useId, useState, type CSSProperties } from 'react';
import {
  Bell, ChevronDown, ClipboardPaste, Clock, Copy, CopyPlus, ListPlus, MoreHorizontal, Pencil, Plus, Trash2
} from 'lucide-react';
import { departmentIcon, TASK_STATUS_DOTS } from '../../lib/constants';
import { useLanguage } from '../../i18n';
import { jobCount } from '../../lib/jobCount';
import { TONE_CHIP, toneVars } from '../../lib/tone';
import { cn, fillTemplate, formatTime, readableTextColor } from '../../lib/utils';
import { parseClipboardTable } from '../../lib/grid';
import { useTaskClipboard } from '../../lib/taskClipboard';
import type { Department, EventTask } from '../../types';
import { ProgressBar } from '../ui/Progress';

interface DepartmentSectionProps {
  department: Department;
  tasks: EventTask[];
  canEdit: boolean;
  /** Opens the full task form (details, instructions, times, attachments) */
  onAddTask: (departmentId: string) => void;
  onOpenTask: (task: EventTask) => void;
  /** Creates a task instantly from a single line of text */
  onQuickAdd: (departmentId: string, title: string) => Promise<void>;
  /** Creates several tasks from a block pasted out of a spreadsheet */
  onQuickAddMany: (departmentId: string, rows: string[][]) => Promise<void>;
  /** Quick actions on a task row */
  onEditTask: (task: EventTask) => void;
  onDeleteTask: (task: EventTask) => void;
  /** Puts the task on the app clipboard, ready to paste into another department or event */
  onCopyTask: (task: EventTask) => void;
  /** Creates a copy of the task in this same department */
  onDuplicateTask: (task: EventTask) => Promise<void>;
  /** Drops the copied tasks into this department */
  onPasteTasks: (departmentId: string) => Promise<void>;
  /** Notify only this department */
  onNotify: (departmentId: string) => void;
  /** A task was dropped onto this section (move it here) */
  onDropTask: (taskId: string) => void;
}

export function DepartmentSection({
  department, tasks, canEdit, onAddTask, onOpenTask, onQuickAdd, onQuickAddMany, onEditTask, onDeleteTask,
  onCopyTask, onDuplicateTask, onPasteTasks, onNotify, onDropTask
}: DepartmentSectionProps) {
  const { t, deptName, lang } = useLanguage();
  const clipboard = useTaskClipboard();
  const [context, setContext] = useState<{x:number;y:number;task:EventTask} | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');
  const [adding, setAdding] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const Icon = departmentIcon(department.icon);
  const listId = useId();
  const { done, total } = jobCount(tasks);

  const submitQuickAdd = async () => {
    const title = quickTitle.trim();
    if (!title || adding) return;
    setAdding(true);
    try {
      await onQuickAdd(department.id, title);
      setQuickTitle('');
    } finally {
      setAdding(false);
    }
  };

  /** A block pasted from Google Sheets becomes one task per line */
  const handleQuickPaste = async (event: React.ClipboardEvent<HTMLInputElement>) => {
    const text = event.clipboardData.getData('text/plain');
    if (!text || !/[\t\n]/.test(text)) return;
    const rows = parseClipboardTable(text).filter((row) => row.some((cell) => cell.trim() !== ''));
    if (rows.length === 0) return;
    event.preventDefault();
    setAdding(true);
    try {
      await onQuickAddMany(department.id, rows);
      setQuickTitle('');
    } finally {
      setAdding(false);
    }
  };

  const rowAction =
    'rounded-md p-1 text-slate-500 transition-colors hover:bg-slate-200 hover:text-navy-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-gold-300 dark:focus-visible:ring-gold-400';
  const headAction =
    'shrink-0 rounded-lg p-1.5 text-slate-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 dark:text-slate-400 dark:focus-visible:ring-gold-400 [@media(pointer:coarse)]:p-2.5';

  return (
    <section
      onDragOver={(e) => {
        if (!canEdit) return;
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        if (!canEdit) return;
        e.preventDefault();
        setDragOver(false);
        const taskId = e.dataTransfer.getData('text/task-id');
        if (taskId) onDropTask(taskId);
      }}
      className={cn(
        'flex flex-col overflow-hidden rounded-2xl border bg-white shadow-card transition-[border-color,box-shadow] duration-200 dark:bg-slate-900',
        dragOver
          ? 'border-gold-400 ring-2 ring-gold-300/60'
          : 'border-slate-200/80 dark:border-slate-800'
      )}
      title={canEdit ? t('tasks.dragHint') : undefined}
    >
      <span aria-hidden="true" className="h-1 shrink-0" style={{ backgroundColor: department.color }} />
      <header className="flex select-none items-center gap-1 px-3 py-2.5">
        <h3 className="min-w-0 flex-1">
          <button
            type="button"
            aria-expanded={!collapsed}
            aria-controls={listId}
            onClick={() => setCollapsed((v) => !v)}
            className="flex w-full items-center gap-2.5 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 dark:focus-visible:ring-gold-400"
          >
            <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', TONE_CHIP)} style={toneVars(department.color) as CSSProperties}>
              <Icon aria-hidden="true" className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 text-[13px] font-bold leading-tight text-slate-800 dark:text-slate-100">{deptName(department)}</span>
              <span className="mt-1 flex items-center gap-2">
                <ProgressBar
                  value={done}
                  max={total}
                  color={department.color}
                  size="sm"
                  label={fillTemplate(t('events.jobsDoneOf'), { done, total })}
                  className="w-16"
                />
                <span aria-hidden="true" className="text-[11px] font-semibold tabular-nums text-slate-500 dark:text-slate-400">{done}/{total}</span>
              </span>
            </span>
          </button>
        </h3>
        {canEdit && (
          <>
            <button
              type="button"
              onClick={() => onNotify(department.id)}
              title={t('events.notify')}
              aria-label={`${t('events.notify')}: ${deptName(department)}`}
              className={cn(headAction, 'hover:bg-gold-50 hover:text-gold-700 dark:hover:bg-gold-950/40 dark:hover:text-gold-300')}
            >
              <Bell className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onAddTask(department.id)}
              title={t('tasks.detailedTask')}
              aria-label={`${t('tasks.detailedTask')}: ${deptName(department)}`}
              className={cn(headAction, 'hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-100')}
            >
              <ListPlus className="h-4 w-4" />
            </button>
          </>
        )}
        {/* For the mouse: the name beside it is the button that says so */}
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => setCollapsed((v) => !v)}
          title={t('events.foldDepartment')}
          className={cn(headAction, 'hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-100')}
        >
          <ChevronDown className={cn('h-4 w-4 transition-transform duration-200', collapsed && '-rotate-90')} />
        </button>
      </header>

      {!collapsed && (
        <div id={listId} className="flex flex-1 animate-fade-in flex-col border-t border-slate-100 dark:border-slate-800">
          {tasks.length === 0 ? (
            <p className="px-3 py-4 text-xs italic text-slate-500 dark:text-slate-400">{t('events.noTasksDept')}</p>
          ) : (
            <ol className="flex-1 divide-y divide-slate-100 dark:divide-slate-800/60">
              {tasks.map((task, index) => (
                <li
                  key={task.id}
                  tabIndex={0}
                  onContextMenu={event => { if (!canEdit) return; event.preventDefault(); setContext({x:event.clientX,y:event.clientY,task}); }}
                  onKeyDown={event => {
                    if (event.target !== event.currentTarget) return;
                    if (event.key === 'Enter') { event.preventDefault(); onOpenTask(task); }
                    if (canEdit && (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10'))) { event.preventDefault(); const rect=event.currentTarget.getBoundingClientRect(); setContext({x:rect.left+20,y:rect.bottom,task}); }
                  }}
                  draggable={canEdit}
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/task-id', task.id);
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onClick={() => onOpenTask(task)}
                  className={cn(
                    'group relative flex animate-page-in cursor-pointer items-start gap-2 px-3 py-2 transition-colors hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-navy-500 dark:hover:bg-slate-800/60 dark:focus-visible:bg-slate-800/60 dark:focus-visible:ring-gold-400',
                    canEdit && 'active:cursor-grabbing'
                  )}
                >
                  <span className="w-4 shrink-0 pt-px text-right text-xs font-bold tabular-nums text-slate-500 dark:text-slate-400">
                    {index + 1}.
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className={cn(
                        'block text-[13px] leading-snug [overflow-wrap:anywhere]',
                        task.status === 'completed' || task.status === 'cancelled'
                          ? 'text-slate-500 line-through decoration-slate-400/70 dark:text-slate-400'
                          : 'text-slate-800 dark:text-slate-100'
                      )}
                    >
                      {task.title}
                    </span>
                    {(task.start_time || task.assigned_staff) && (
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500 dark:text-slate-400">
                        {task.start_time && (
                          <span className="inline-flex items-center gap-0.5 tabular-nums">
                            <Clock className="h-3 w-3" /> {formatTime(task.start_time, lang)}
                          </span>
                        )}
                        {task.assigned_staff && <span>{task.assigned_staff}</span>}
                      </span>
                    )}
                  </span>
                  {(task.priority === 'high' || task.priority === 'urgent') && (
                    <span
                      className={cn(
                        'mt-0.5 shrink-0 rounded-full px-1.5 py-px text-[10px] font-bold uppercase',
                        task.priority === 'urgent'
                          ? 'bg-red-100 text-red-600 dark:bg-red-900/50 dark:text-red-300'
                          : 'bg-orange-100 text-orange-600 dark:bg-orange-900/50 dark:text-orange-300'
                      )}
                    >
                      {t(`priority.${task.priority}`)}
                    </span>
                  )}
                  {canEdit && (
                    // Laid over the end of the row while it is pointed at, so the name of the job keeps the width
                    <span className="pointer-events-none absolute right-7 top-1 flex items-center gap-0.5 rounded-lg bg-white p-0.5 opacity-0 shadow-card ring-1 ring-slate-200 transition-opacity group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100 dark:bg-slate-900 dark:ring-slate-700 [@media(hover:none)]:hidden">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onCopyTask(task);
                        }}
                        title={t('tasks.copyTask')}
                        className={rowAction}
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          void onDuplicateTask(task);
                        }}
                        title={t('tasks.duplicateTask')}
                        className={rowAction}
                      >
                        <CopyPlus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onEditTask(task);
                        }}
                        title={t('common.edit')}
                        className={rowAction}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteTask(task);
                        }}
                        title={t('common.delete')}
                        className="rounded-md p-1 text-slate-500 transition-colors hover:bg-red-100 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 dark:text-slate-300 dark:hover:bg-red-950/50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  )}
                  <span
                    className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: TASK_STATUS_DOTS[task.status] }}
                    title={t(`taskStatus.${task.status}`)}
                  >
                    <span className="sr-only">{t(`taskStatus.${task.status}`)}</span>
                  </span>
                  {/* Without a pointer to hover with, one button that opens the same menu as a right click */}
                  {canEdit && (
                    <button
                      type="button"
                      aria-haspopup="menu"
                      aria-label={`${t('common.actions')}: ${task.title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        const box = e.currentTarget.getBoundingClientRect();
                        setContext({ x: box.right - 288, y: box.bottom, task });
                      }}
                      className="-my-1.5 -mr-2 hidden h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 active:bg-slate-200 dark:text-slate-300 dark:active:bg-slate-700 [@media(hover:none)]:flex"
                    >
                      <MoreHorizontal aria-hidden="true" className="h-4 w-4" />
                    </button>
                  )}
                </li>
              ))}
            </ol>
          )}

          {canEdit && (
            <div className="flex items-center gap-1.5 border-t border-slate-100 p-2 dark:border-slate-800">
              <input
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                onPaste={(e) => void handleQuickPaste(e)}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    submitQuickAdd();
                  }
                }}
                placeholder={t('tasks.quickAddPlaceholder')}
                title={t('tasks.quickAddPasteHint')}
                disabled={adding}
                className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[13px] placeholder:text-slate-400 focus:border-navy-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:focus:border-gold-400 dark:focus:bg-slate-900"
              />
              {clipboard && (
                <button
                  onClick={() => void onPasteTasks(department.id)}
                  title={t('tasks.pasteHere')}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2 py-1.5 text-[11px] font-semibold text-slate-500 transition-colors hover:bg-slate-50 hover:text-navy-700 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-gold-300"
                >
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  {clipboard.items.length}
                </button>
              )}
              <button
                onClick={submitQuickAdd}
                disabled={adding || !quickTitle.trim()}
                className="shrink-0 rounded-lg p-1.5 transition-[opacity,transform] duration-150 hover:scale-105 active:scale-95 disabled:pointer-events-none disabled:opacity-30"
                style={{ backgroundColor: department.color, color: readableTextColor(department.color) }}
                aria-label={t('common.add')}
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      )}
      {context && canEdit && <ContextMenu x={context.x} y={context.y} title={context.task.title} onClose={() => setContext(null)} actions={[
        {label:t('tasks.taskDetails'),onSelect:()=>onOpenTask(context.task)},
        {label:t('common.edit'),onSelect:()=>onEditTask(context.task)},
        {label:t('tasks.copyTask'),divider:true,onSelect:()=>onCopyTask(context.task)},
        {label:t('tasks.duplicateTask'),onSelect:()=>void onDuplicateTask(context.task)},
        {label:lang === 'th' ? 'เพิ่มงานในแผนกนี้' : 'Add task to this department',onSelect:()=>onAddTask(department.id)},
        {label:t('tasks.pasteHere'),disabled:!clipboard,onSelect:()=>void onPasteTasks(department.id)},
        {label:t('tasks.deleteTask'),danger:true,divider:true,onSelect:()=>onDeleteTask(context.task)}
      ]} />}
    </section>
  );
}
