import { Skeleton } from "@/components/ui/skeleton";

export function SongGridSkeleton({ count = 6 }: { count?: number }) {
  return <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: count }, (_, i) => <div key={i} className="rounded-2xl border border-border bg-surface p-5"><div className="flex gap-3"><Skeleton className="size-10" /><div className="flex-1"><Skeleton className="h-5 w-2/3" /><Skeleton className="mt-2 h-4 w-1/2" /></div></div><Skeleton className="mt-5 h-4 w-3/4" /><Skeleton className="mt-4 h-9 w-full" /></div>)}</div>;
}
