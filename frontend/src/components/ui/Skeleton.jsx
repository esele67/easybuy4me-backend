const Skeleton = ({ className = "" }) => (
  <div
    aria-hidden="true"
    className={`relative overflow-hidden rounded-lg bg-stone-200/70 ${className}`}
  >
    <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-white/70 to-transparent" />
  </div>
);

export const StatCardSkeleton = () => (
  <div className="rounded-2xl border border-border bg-white p-5">
    <Skeleton className="h-4 w-24" />
    <Skeleton className="mt-4 h-8 w-32" />
    <Skeleton className="mt-3 h-3 w-40 max-w-full" />
  </div>
);

export const TableSkeleton = ({ rows = 5 }) => (
  <div
    role="status"
    aria-label="Loading records"
    className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-white"
  >
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className="flex items-center gap-4 p-4">
        <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-3.5 w-2/3" />
          <Skeleton className="h-3 w-1/3" />
        </div>
        <Skeleton className="hidden h-6 w-20 rounded-full sm:block" />
      </div>
    ))}
  </div>
);

export const CardGridSkeleton = ({ count = 6 }) => (
  <div
    role="status"
    aria-label="Loading items"
    className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"
  >
    {Array.from({ length: count }, (_, i) => (
      <div key={i} className="rounded-2xl border border-border bg-white p-4">
        <Skeleton className="aspect-video w-full rounded-xl" />
        <Skeleton className="mt-4 h-4 w-3/4" />
        <Skeleton className="mt-3 h-3 w-1/2" />
        <Skeleton className="mt-5 h-11 w-full" />
      </div>
    ))}
  </div>
);

export default Skeleton;