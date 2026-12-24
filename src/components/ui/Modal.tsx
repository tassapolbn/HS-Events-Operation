import { useEffect, useId, useRef, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useExitGhost } from '../../hooks/useExitGhost';
import { useLanguage } from '../../i18n';
import { cn } from '../../lib/utils';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  children: ReactNode;
  footer?: ReactNode;
  onConfirm?: () => void | Promise<void>;
  confirmDisabled?: boolean;
}

const sizes = {
  sm: 'max-w-md',
  md: 'max-w-xl',
  lg: 'max-w-3xl',
  xl: 'max-w-5xl'
};

/** What Tab can reach, in order */
const TABBABLE = 'a[href],button:not(:disabled),input:not(:disabled):not([type=hidden]),select:not(:disabled),textarea:not(:disabled),[contenteditable]:not([contenteditable="false"]),[tabindex]:not([tabindex="-1"])';

export function Modal({ open, onClose, title, subtitle, size = 'md', children, footer, onConfirm, confirmDisabled }: ModalProps) {
  const { t } = useLanguage();
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const confirming = useRef(false);
  // The latest onClose, read when Escape is pressed. Most callers pass a new
  // function on every render; when that restarted the effect below, the focus
  // was pulled out of the field being typed in after every single letter.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  // Where the focus was before the dialog opened, read before a field inside
  // it takes the focus with autoFocus, so closing can put it back
  const openerRef = useRef<HTMLElement | null>(null);
  if (open && openerRef.current === null && typeof document !== 'undefined') {
    openerRef.current = document.activeElement as HTMLElement | null;
  }
  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    // A field that took the focus on opening keeps it; otherwise the dialog takes it
    if (dialog && !dialog.contains(document.activeElement)) dialog.focus();
    const onKey = (e: KeyboardEvent) => {
      const dialogs = document.querySelectorAll('[role=dialog]');
      if (e.key === 'Escape' && dialogs[dialogs.length - 1] === dialogRef.current) onCloseRef.current();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      const dialogs = document.querySelectorAll<HTMLElement>('[role=dialog]');
      if (dialogs.length === 0) document.body.style.overflow = '';
      const opener = openerRef.current;
      openerRef.current = null;
      if (opener && opener !== document.body && opener.isConnected) opener.focus();
      else dialogs[dialogs.length - 1]?.focus();
    };
  }, [open]);
  useExitGhost(rootRef, open);

  /** Tab goes round inside the dialog instead of wandering off into the page behind it */
  const keepTabInside = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const dialog = dialogRef.current;
    if (e.key !== 'Tab' || !dialog || !dialog.contains(e.target as Node)) return;
    const stops = [...dialog.querySelectorAll<HTMLElement>(TABBABLE)].filter((element) => element.getClientRects().length > 0);
    const first = stops[0];
    const last = stops[stops.length - 1];
    if (!first) {
      e.preventDefault();
      return;
    }
    const active = document.activeElement;
    if (e.shiftKey ? active === first || active === dialog : active === last) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
    }
  };

  if (!open) return null;

  return createPortal(
    <div ref={rootRef} className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <div data-scrim className="absolute inset-0 animate-fade-in bg-navy-950/60 backdrop-blur-sm" onClick={onClose} />
      <div
        ref={dialogRef}
        tabIndex={-1}
        onKeyDownCapture={e => {
          if (!onConfirm || e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
          // Portal events reach ancestor dialogs too; only the top dialog owns Enter.
          const dialogs = document.querySelectorAll('[role=dialog]');
          if (dialogs[dialogs.length - 1] !== dialogRef.current || !dialogRef.current?.contains(e.target as Node)) return;
          // Keep native button activation and selecting an option intact.
          if (e.target instanceof HTMLElement && e.target.closest('button,select,[role=combobox],input[type=color]')) return;
          // Let multiline fields and rich-text editors handle Enter themselves.
          if (e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.closest('textarea,[contenteditable]:not([contenteditable="false"])'))) return;
          e.preventDefault();
          e.stopPropagation();
          if (confirmDisabled || confirming.current || e.repeat) return;
          confirming.current = true;
          Promise.resolve().then(onConfirm).finally(() => { confirming.current = false; });
        }}
        onKeyDown={keepTabInside}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={subtitle ? `${id}-subtitle` : undefined}
        data-panel="sheet"
        className={cn(
          // A sheet that rises from the bottom on a phone, a dialog in the middle elsewhere
          'relative z-10 flex max-h-[92vh] w-full animate-sheet-in flex-col rounded-t-3xl bg-white shadow-2xl focus:outline-none',
          'sm:m-4 sm:animate-dialog-in sm:rounded-3xl dark:bg-slate-900 dark:ring-1 dark:ring-white/10',
          sizes[size]
        )}
      >
        <span aria-hidden="true" className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-slate-300 sm:hidden dark:bg-slate-700" />
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 pb-4 pt-2.5 sm:px-6 sm:pt-4 dark:border-slate-800">
          <div className="min-w-0">
            <h2 id={`${id}-title`} className="text-base font-semibold text-slate-900 sm:text-lg dark:text-white">{title}</h2>
            {subtitle && <p id={`${id}-subtitle`} className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="-mr-1.5 rounded-xl p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 dark:hover:bg-slate-800 dark:hover:text-slate-200 dark:focus-visible:ring-gold-400"
            aria-label={t('common.close')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-2 border-t border-slate-100 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:px-6 dark:border-slate-800 max-sm:[&>button]:flex-1">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
