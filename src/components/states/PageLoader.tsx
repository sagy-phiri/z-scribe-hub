import { Skeleton } from "@/components/ui/skeleton";

interface PageLoaderProps {
  rows?: number;
}

export function PageLoader({ rows = 5 }: PageLoaderProps) {
  return (
    <div className="space-y-4" aria-label="Loading page">
      <Skeleton className="h-8 w-52" />
      <div className="grid gap-3 sm:grid-cols-2">
        {Array.from({ length: rows }).map((_, index) => (
          <Skeleton key={index} className="h-28 rounded-3xl" />
        ))}
      </div>
    </div>
  );
}
