import type { LucideIcon } from 'lucide-react';
import { Inbox } from 'lucide-react';

interface EmptyStateProps {
  icon?: LucideIcon;
  message: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon: Icon = Inbox, message, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-slate-300 px-4 py-12 text-center dark:border-slate-700">
      <div className="relative flex h-16 w-16 items-center justify-center rounded-full bg-navy-50 dark:bg-slate-800">
        {/* A stretch of the logo's gold ribbon around the icon */}
        <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className="absolute inset-0 h-full w-full -rotate-45">
          <circle cx="32" cy="32" r="30.5" stroke="#f0b323" strokeWidth="3" strokeLinecap="round" pathLength={100} strokeDasharray="28 100" />
        </svg>
        <Icon className="h-7 w-7 text-navy-600 dark:text-navy-200" />
      </div>
      <p className="max-w-xs text-balance text-sm text-slate-600 dark:text-slate-300">{message}</p>
      {action}
    </div>
  );
}
