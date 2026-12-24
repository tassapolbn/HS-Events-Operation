import { useState } from 'react';
import { CircleCheckBig, CircleHelp, ListTodo } from 'lucide-react';
import { useLanguage } from '../../i18n';
import type { BoardScope } from '../../lib/boardScope';
import { Segmented } from '../ui/Segmented';

/** The question mark beside a switch: explains it on the spot */
export function HelpButton({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const { lang } = useLanguage();
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-label={lang === 'th' ? 'คำอธิบาย' : 'What is this?'}
      onClick={onToggle}
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-white hover:text-navy-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500"
    >
      <CircleHelp aria-hidden="true" className="h-5 w-5" />
    </button>
  );
}

/**
 * Active / Done. One switch for the whole board, so finished work and days that
 * have gone by are one tap away instead of sitting in front of today's work.
 */
export function BoardScopeToggle({
  scope,
  onChange,
  activeCount,
  doneCount,
  extraHint,
  note,
  inline = false
}: {
  scope: BoardScope;
  onChange: (scope: BoardScope) => void;
  activeCount: number;
  doneCount: number;
  extraHint?: string;
  /** A short line at the end of the row */
  note?: string;
  inline?: boolean;
}) {
  const { t } = useLanguage();
  const [showHint, setShowHint] = useState(false);
  return (
    <div className={inline ? 'contents' : 'flex flex-wrap items-center gap-x-4 gap-y-2'}>
      <div className="flex min-w-0 max-w-full items-center gap-1 max-sm:w-full">
        <Segmented
          value={scope}
          onChange={onChange}
          label={t('display.scopeActive')}
          stretch="phone"
          fit
          iconsFrom="xs"
          className="min-w-0"
          options={[
            { value: 'active', label: t('display.scopeActive'), shortLabel: t('display.scopeActiveShort'), icon: ListTodo, count: activeCount },
            { value: 'done', label: t('display.scopeDone'), icon: CircleCheckBig, count: doneCount, tone: 'green' }
          ]}
        />
        <HelpButton open={showHint} onToggle={() => setShowHint((value) => !value)} />
      </div>
      {note && <p className="order-1 text-xs text-slate-500 max-xl:w-full xl:ml-auto">{note}</p>}
      {showHint && (
        <>
          <p className="order-last w-full animate-page-in text-sm leading-relaxed text-slate-600">{t('display.scopeHint')}</p>
          {extraHint && <p className="order-last w-full animate-page-in text-sm leading-relaxed text-slate-600">{extraHint}</p>}
        </>
      )}
    </div>
  );
}
