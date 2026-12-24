import { Skeleton, SkeletonGroup } from '../ui/Skeleton';

/** The Dashboard's shape while it loads: the navy panel, the figures, the lists */
export function DashboardSkeleton() {
  return (
    <SkeletonGroup>
      <div className="space-y-6">
        <div className="space-y-5 rounded-3xl bg-gradient-to-br from-navy-800 to-navy-900 p-5 sm:p-7">
          <div className="space-y-2">
            <div className="h-4 w-48 rounded-lg bg-white/10" />
            <div className="h-8 w-72 max-w-full rounded-lg bg-white/15" />
          </div>
          <div className="h-32 max-w-xl rounded-2xl bg-white/[.08]" />
          <div className="hidden h-20 rounded-xl bg-black/15 sm:block" />
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="col-span-2 h-20 rounded-2xl" />
        </div>
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">
            <Skeleton className="h-28 rounded-2xl" />
            <Skeleton className="h-28 rounded-2xl" />
          </div>
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      </div>
    </SkeletonGroup>
  );
}
