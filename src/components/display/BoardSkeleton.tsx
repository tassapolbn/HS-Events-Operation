import { Skeleton, SkeletonGroup } from '../ui/Skeleton';

/**
 * Content shaped loading state for the display board. The page appears to
 * assemble instead of blank waiting on a spinner, which reads far better on
 * a TV several metres away. The passing light stops for people who prefer
 * reduced motion.
 */
export function BoardSkeleton({ cards = 3 }: { cards?: number }) {
  return (
    <SkeletonGroup>
      <div className="space-y-6">
        {Array.from({ length: 2 }, (_, i) => (
          <div key={i} className="overflow-hidden rounded-3xl border border-slate-200 bg-white">
            <div className="flex items-center gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
              <Skeleton className="h-14 w-14 shrink-0 rounded-2xl" />
              <div className="min-w-0 flex-1 space-y-2.5">
                <Skeleton className="h-5 w-52 max-w-full" />
                <Skeleton className="h-3.5 w-36 max-w-full" />
              </div>
            </div>
            <div className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6 lg:grid-cols-3">
              {Array.from({ length: cards }, (_, j) => (
                <Skeleton key={j} className="h-36 rounded-2xl" />
              ))}
            </div>
          </div>
        ))}
      </div>
    </SkeletonGroup>
  );
}
