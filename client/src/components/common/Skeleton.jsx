export function Skeleton({ className = '' }) {
  return <div className={`animate-pulse rounded-xl bg-blue-100/60 ${className}`} />;
}

export function CardSkeleton() {
  return (
    <div className="rounded-2xl border border-blue-100 bg-white p-5 shadow-card">
      <div className="flex items-center justify-between">
        <Skeleton className="h-5 w-16" />
        <Skeleton className="h-5 w-14" />
      </div>
      <Skeleton className="mt-3 aspect-video w-full" />
      <Skeleton className="mt-4 h-5 w-3/4" />
      <Skeleton className="mt-2 h-4 w-full" />
      <Skeleton className="mt-1 h-4 w-2/3" />
      <div className="mt-4 flex justify-between border-t border-blue-50 pt-3">
        <Skeleton className="h-3.5 w-24" />
        <Skeleton className="h-3.5 w-20" />
      </div>
    </div>
  );
}
