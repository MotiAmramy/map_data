import { Skeleton } from "@/components/ui/skeleton";

const SKELETON_ROWS = 8;

export function EntitiesTableSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="טוען ישויות">
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-8 w-36" />
        <Skeleton className="h-8 w-36" />
      </div>
      <div className="flex flex-col gap-2 rounded-lg border p-3">
        {Array.from({ length: SKELETON_ROWS }, (_, index) => (
          <Skeleton key={index} className="h-8 w-full" />
        ))}
      </div>
    </div>
  );
}
