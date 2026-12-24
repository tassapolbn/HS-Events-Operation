import type { ReactNode } from 'react';
import { useLanguage } from '../../i18n';
import { cn } from '../../lib/utils';

/** One grey block where something is about to be, with a light passing over it */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-lg bg-slate-200/70 dark:bg-slate-800',
        "after:absolute after:inset-0 after:-translate-x-full after:bg-gradient-to-r after:from-transparent after:via-white/60 after:to-transparent after:content-[''] motion-safe:after:animate-shimmer dark:after:via-white/[.06]",
        className
      )}
    />
  );
}

/**
 * The shape of what is loading, instead of a wheel in an empty page. It waits
 * a moment before showing, so a quick load does not flash it.
 */
export function SkeletonGroup({ children, className }: { children: ReactNode; className?: string }) {
  const { t } = useLanguage();
  return (
    <div role="status" className={cn('animate-fade-in', className)} style={{ animationDelay: '120ms', animationFillMode: 'both' }}>
      <span className="sr-only">{t('common.loading')}</span>
      <div aria-hidden="true">{children}</div>
    </div>
  );
}

function SkeletonRow() {
  return (
    <div className="flex gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
      <Skeleton className="h-[4.5rem] w-14 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1 space-y-2.5 pt-1">
        <Skeleton className="h-4 w-3/5 max-w-xs" />
        <Skeleton className="h-3 w-4/5 max-w-sm" />
        <Skeleton className="h-2 w-2/5 max-w-[16rem] rounded-full" />
      </div>
    </div>
  );
}

/** For lists of events and requests */
export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <SkeletonGroup>
      <div className="space-y-3">
        {Array.from({ length: rows }, (_, i) => (
          <SkeletonRow key={i} />
        ))}
      </div>
    </SkeletonGroup>
  );
}

/** For a page with one record on it: a title, a line of facts, then the body */
export function PageSkeleton() {
  return (
    <SkeletonGroup>
      <div className="space-y-5">
        <div className="space-y-3">
          <Skeleton className="h-8 w-2/3 max-w-md rounded-xl" />
          <Skeleton className="h-4 w-1/2 max-w-sm" />
        </div>
        <Skeleton className="h-12 w-full rounded-2xl" />
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    </SkeletonGroup>
  );
}
