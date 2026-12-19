import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@melodix/shared/api-client";
import type { Performance } from "@melodix/shared/types";
import { scoreLabel } from "@melodix/shared/voice";
import { LoaderCircle, Mic2, Play, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { EmptyState } from "@/components/empty-state";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { ErrorState } from "@/components/error-state";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api-client";
import { formatDate } from "@/lib/utils";

export function PerformancesPage() {
  const [page, setPage] = useState(1);
  const query = useQuery({ queryKey: queryKeys.performances(page), queryFn: () => api.performances.mine(page) });

  return <>
    <PageHeader eyebrow="Your voice" title="My performances" description="Scores and private recordings from your karaoke sessions." />
    {query.isLoading && <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20 w-full" />)}</div>}
    {query.isError && <ErrorState message="Unable to load performances." retry={() => void query.refetch()} />}
    {query.data && query.data.data.length === 0 && <EmptyState title="No performances yet" description="Open a song, press Sing & score, and your results show up here." />}
    <div className="space-y-3">{query.data?.data.map((p) => <PerformanceRow key={p.id} performance={p} />)}</div>
    {query.data && query.data.meta.totalPages > 1 && <div className="mt-5 flex justify-center gap-2">
      <Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
      <Button variant="outline" disabled={page >= query.data.meta.totalPages} onClick={() => setPage(page + 1)}>Next</Button>
    </div>}
  </>;
}

function PerformanceRow({ performance: p }: { performance: Performance }) {
  const client = useQueryClient();
  const [audio, setAudio] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const load = useMutation({ mutationFn: () => api.performances.recordingUrl(p.id), onSuccess: (r) => setAudio(r.data.url), onError: (e) => toast.error(e.message) });
  const remove = useMutation({
    mutationFn: () => api.performances.remove(p.id),
    onSuccess: () => { toast.success("Performance deleted"); void client.invalidateQueries({ queryKey: queryKeys.performancesAll }); }
  });
  return <Card><CardContent className="flex flex-wrap items-center gap-4 py-4">
    <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-primary-soft text-2xl font-display font-extrabold tabular-nums text-primary">{p.score}</span>
    <div className="min-w-0 flex-1">
      <Link to={`/songs/${p.song.id}`} className="block truncate font-semibold hover:underline">{p.song.title}</Link>
      <p className="truncate text-sm text-muted">{p.song.artist} · {scoreLabel(p.score)} · {formatDate(p.createdAt)}{p.roomId ? " · in a room" : ""}</p>
    </div>
    {audio ? <audio src={audio} controls autoPlay className="w-full sm:w-72" />
      : p.recordingPath && <Button variant="outline" size="sm" onClick={() => load.mutate()} disabled={load.isPending}>{load.isPending ? <LoaderCircle className="size-4 animate-spin" /> : <Play className="size-4" />}Listen</Button>}
    {!p.recordingPath && <span className="flex items-center gap-1 text-xs text-muted"><Mic2 className="size-3" />score only</span>}
    <Button variant="ghost" size="icon" aria-label="Delete performance" disabled={remove.isPending} onClick={() => setConfirming(true)}><Trash2 className="size-4" /></Button>
    <AlertDialog open={confirming} onOpenChange={setConfirming}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this performance?</AlertDialogTitle>
          <AlertDialogDescription>{p.recordingPath ? "The score and its recording are deleted." : "The score is deleted."} This cannot be undone.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={() => remove.mutate()}>Delete</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </CardContent></Card>;
}
