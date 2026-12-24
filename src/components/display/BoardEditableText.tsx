import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../i18n';
import { useTaskMutations } from '../../hooks/useTasks';
import { useSessionMutations } from '../../hooks/useSessions';
import { useEventMutations } from '../../hooks/useEvents';
import { useToast } from '../ui/Toast';
import { RichTextEditor } from '../editor/LazyRichTextEditor';
import { RichTextViewer } from '../editor/RichTextViewer';
import { LinkifiedText } from '../ui/LinkifiedText';

export const BoardInlineEditContext = createContext(true);

type Target = { entity: 'task'; field: 'title' | 'description' | 'notes' | 'assigned_staff' | 'instructions' | 'work_location' | 'setup_location' }
  | { entity: 'session'; field: 'title' | 'location' | 'time_note' | 'note' }
  | { entity: 'event'; field: 'name' | 'description' | 'additional_notes' | 'location' | 'setup_location' | 'setup_start_note' | 'venue_ready_note' | 'event_start_note' | 'event_finish_note' | 'breakdown_start_note' | 'breakdown_deadline_note' };

export function BoardEditableText({ entity, field, id, eventId, value, label, rich = false, placeholder, className = '' }: Target & {
  id: string; eventId: string; value: string | null; label: string; rich?: boolean; placeholder?: string; className?: string;
}) {
  const { isEventsTeam } = useAuth();
  const inlineEditEnabled = useContext(BoardInlineEditContext);
  const canInlineEdit = isEventsTeam && inlineEditEnabled;
  const { t, lang } = useLanguage();
  const { toast } = useToast();
  const { updateTask } = useTaskMutations(eventId);
  const { updateSession } = useSessionMutations(eventId);
  const { updateEvent } = useEventMutations();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [saved, setSaved] = useState<{ source: string | null; value: string } | null>(null);
  const busy = useRef(false);
  const pending = updateTask.isPending || updateSession.isPending || updateEvent.isPending;
  const displayed = saved?.source === value ? saved.value : value ?? '';
  useEffect(() => {
    if (!canInlineEdit) setEditing(false);
  }, [canInlineEdit]);
  const save = async () => {
    if (!canInlineEdit || busy.current) return;
    if (((entity === 'task' && field === 'title') || field === 'name') && !draft.trim()) { toast(t('validation.required'), 'error'); return; }
    if (draft === displayed) { setEditing(false); return; }
    busy.current = true;
    try {
      const patch = { id, [field]: rich ? draft : draft.trim() };
      if (entity === 'task') await updateTask.mutateAsync(patch);
      else if (entity === 'session') await updateSession.mutateAsync(patch);
      else await updateEvent.mutateAsync(patch);
      setSaved({ source: value, value: rich ? draft : draft.trim() });
      setEditing(false);
      toast(t('common.savedSuccess'));
    } catch { toast(t('common.errorGeneric'), 'error'); }
    finally { busy.current = false; }
  };
  if (!editing || !canInlineEdit) return <span className={className}>
    <span role={canInlineEdit ? 'button' : undefined} tabIndex={canInlineEdit ? 0 : undefined}
      aria-label={canInlineEdit ? `${t('common.edit')}: ${label}` : undefined}
      title={canInlineEdit ? (lang === 'th' ? 'คลิกเพื่อแก้ไข' : 'Click to edit') : undefined}
      className={canInlineEdit ? 'cursor-text rounded outline-none hover:ring-1 hover:ring-current focus-visible:ring-2' : ''}
      onClick={canInlineEdit ? e => { e.stopPropagation(); if (e.target instanceof Element && e.target.closest('a')) return; setDraft(displayed); setEditing(true); } : undefined}
      onKeyDown={canInlineEdit ? e => { if (e.target instanceof Element && e.target.closest('a')) return; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); setDraft(displayed); setEditing(true); } } : undefined}>
      {rich ? <RichTextViewer html={displayed} /> : displayed ? <LinkifiedText text={displayed} /> : placeholder || (canInlineEdit ? '—' : '')}
    </span>
  </span>;
  return <span className={`inline-block max-w-full rounded-xl bg-white p-2 text-sm font-normal text-slate-800 shadow-lg ring-2 ring-teal-500 ${className}`}
    onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()} onKeyDownCapture={e => {
      if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (!busy.current) setEditing(false); }
      // In the text editor Enter makes a new line or list item, as it does in the windows; Ctrl+Enter saves
      if (e.key === 'Enter' && (rich ? e.ctrlKey || e.metaKey : !e.shiftKey) && !e.repeat && !(e.target instanceof HTMLElement && e.target.closest('button,select'))) { e.preventDefault(); e.stopPropagation(); void save(); }
    }}>
    {rich ? <RichTextEditor autoFocus value={draft} onChange={setDraft} placeholder={label} /> :
      <textarea autoFocus aria-label={label} value={draft} disabled={pending} rows={Math.min(5, Math.max(1, draft.split('\n').length))}
        onChange={e => setDraft(e.target.value)} className="block min-w-32 max-w-full resize-y rounded border border-slate-300 px-2 py-1 text-slate-900" />}
    <span className="mt-1 flex items-center gap-2 text-xs">
      {rich ? <span className="text-slate-500 [@media(pointer:coarse)]:hidden">{lang === 'th' ? 'Ctrl+Enter บันทึก' : 'Ctrl+Enter saves'}</span> :
        <span className="text-slate-500">{lang === 'th' ? 'Enter บันทึก · Shift+Enter ขึ้นบรรทัดใหม่' : 'Enter saves · Shift+Enter new line'}</span>}
      <button type="button" aria-label={t('common.save')} disabled={pending} onClick={() => void save()} className="ml-auto rounded-lg bg-teal-700 p-2 text-white transition-colors hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-1 disabled:opacity-50 [@media(pointer:coarse)]:p-3"><Check className="h-4 w-4" /></button>
      <button type="button" aria-label={t('common.cancel')} disabled={pending} onClick={() => setEditing(false)} className="rounded-lg p-2 text-slate-600 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 [@media(pointer:coarse)]:p-3"><X className="h-4 w-4" /></button>
    </span>
  </span>;
}
