import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Info, X, XCircle } from 'lucide-react';
import { useLanguage } from '../../i18n';
import { cn, randomId } from '../../lib/utils';

type ToastKind = 'success' | 'error' | 'info';

/** A button on the toast, such as Undo. The toast closes once it is pressed. */
export interface ToastAction {
  label: string;
  onClick: () => void;
}

interface ToastItem {
  id: string;
  kind: ToastKind;
  message: string;
  action?: ToastAction;
}

interface ToastContextValue {
  toast: (message: string, kind?: ToastKind, action?: ToastAction) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

/** More than this and they start covering the page; the oldest makes room */
const MOST = 4;
const LEAVING_MS = 170;

/** The tick writes itself, so a save is seen as well as read */
function DrawnTick() {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="h-5 w-5 shrink-0 text-emerald-500">
      <circle cx="10" cy="10" r="9" fill="currentColor" fillOpacity=".16" stroke="currentColor" strokeWidth="1.6" />
      <path d="m6 10.4 2.7 2.7L14 7.6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={24} className="animate-check-draw" />
    </svg>
  );
}

const icons: Record<ToastKind, ReactNode> = {
  success: <DrawnTick />,
  error: <XCircle className="h-5 w-5 shrink-0 text-red-500" />,
  info: <Info className="h-5 w-5 shrink-0 text-sky-500" />
};

const looks: Record<ToastKind, { border: string; timer: string }> = {
  success: { border: 'border-emerald-200 dark:border-emerald-900', timer: 'bg-emerald-500' },
  error: { border: 'border-red-200 dark:border-red-900', timer: 'bg-red-500' },
  info: { border: 'border-sky-200 dark:border-sky-900', timer: 'bg-sky-500' }
};

function ToastCard({ item, onGone }: { item: ToastItem; onGone: (id: string) => void }) {
  const { t } = useLanguage();
  // Leave time to reach the button on a toast that offers one, and to read what went wrong
  const lifetime = item.action ? 8000 : item.kind === 'error' ? 7000 : 4200;
  const [paused, setPaused] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const left = useRef(lifetime);
  /** Where the keyboard was before it came into this message */
  const cameFrom = useRef<HTMLElement | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const close = () => {
    if (card.current?.contains(document.activeElement)) cameFrom.current?.focus({ preventScroll: true });
    setLeaving(true);
  };

  // Resting the pointer on a toast, or tabbing into it, stops the clock
  useEffect(() => {
    if (paused || leaving) return;
    const since = Date.now();
    const timer = window.setTimeout(() => setLeaving(true), left.current);
    return () => {
      window.clearTimeout(timer);
      left.current = Math.max(600, left.current - (Date.now() - since));
    };
  }, [paused, leaving]);

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => onGone(item.id), LEAVING_MS);
    return () => window.clearTimeout(timer);
  }, [leaving, item.id, onGone]);

  return (
    <div
      ref={card}
      role={item.kind === 'error' ? 'alert' : undefined}
      onPointerEnter={(e) => e.pointerType === 'mouse' && setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={(e) => {
        setPaused(true);
        const from = e.relatedTarget as HTMLElement | null;
        if (from && !e.currentTarget.contains(from)) cameFrom.current = from;
      }}
      onBlur={() => setPaused(false)}
      className={cn(
        'pointer-events-auto relative flex items-start gap-3 overflow-hidden rounded-2xl border bg-white p-3.5 shadow-lift dark:bg-slate-900',
        leaving ? 'animate-toast-out' : 'animate-toast-in',
        looks[item.kind].border
      )}
    >
      {icons[item.kind]}
      <p className="min-w-0 flex-1 break-words text-sm text-slate-700 dark:text-slate-200">{item.message}</p>
      {item.action && (
        <button
          type="button"
          onClick={() => {
            close();
            item.action?.onClick();
          }}
          className="-my-1 shrink-0 rounded-lg px-2.5 py-1 text-sm font-bold text-navy-700 transition-colors hover:bg-navy-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 dark:text-gold-400 dark:hover:bg-slate-800 dark:focus-visible:ring-gold-400"
        >
          {item.action.label}
        </button>
      )}
      <button
        type="button"
        onClick={close}
        aria-label={t('common.close')}
        className="-my-1.5 -mr-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 dark:hover:bg-slate-800 dark:hover:text-slate-200 dark:focus-visible:ring-gold-400"
      >
        <X className="h-4 w-4" />
      </button>
      {/* How long it will stay */}
      <span
        aria-hidden="true"
        className={cn('absolute inset-x-0 bottom-0 h-0.5 origin-left opacity-70 motion-safe:animate-timer motion-reduce:hidden', looks[item.kind].timer)}
        style={{ animationDuration: `${lifetime}ms`, animationPlayState: paused ? 'paused' : 'running' }}
      />
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const { t } = useLanguage();
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback((message: string, kind: ToastKind = 'success', action?: ToastAction) => {
    setItems((prev) => [...prev, { id: randomId(), kind, message, action }].slice(-MOST));
  }, []);

  // One value for good: a message on screen must not redraw every page that can send one
  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {createPortal(
        <div
          // Always on the page, so a screen reader notices what is added to it
          role="region"
          aria-label={t('common.messages')}
          aria-live="polite"
          className="pointer-events-none fixed inset-x-4 bottom-4 z-[70] flex flex-col gap-2 pb-[env(safe-area-inset-bottom)] sm:left-auto sm:w-full sm:max-w-sm"
        >
          {items.map((item) => (
            <ToastCard key={item.id} item={item} onGone={dismiss} />
          ))}
        </div>,
        document.body
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
