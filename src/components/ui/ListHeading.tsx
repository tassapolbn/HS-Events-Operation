import type { ReactNode } from 'react';

interface ListHeadingProps {
  label: string;
  count?: number;
  /** A gold dot: this is what is on now */
  live?: boolean;
  /** At the right end, such as "View all" */
  action?: ReactNode;
}

/** The heading of a part of a list: its name, how many, and a line to the edge */
export function ListHeading({ label, count, live, action }: ListHeadingProps) {
  return (
    <div className="flex items-center gap-3 text-sm">
      {live && <span aria-hidden="true" className="ml-1 h-2.5 w-2.5 shrink-0 rounded-full bg-gold-400 motion-safe:animate-pulse-gold" />}
      <h2 className="font-bold text-navy-800 dark:text-white">{label}</h2>
      {count !== undefined && (
        <span className="rounded-full bg-slate-200/70 px-2 text-xs font-bold tabular-nums leading-5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">{count}</span>
      )}
      <span aria-hidden="true" className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
      {action}
    </div>
  );
}
