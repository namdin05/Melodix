import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink, Mic, Music2 } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { ErrorState } from "@/components/error-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { songApi, songKeys } from "@/features/songs/api";
import { formatDate } from "@/lib/utils";

export function SongDetailPage() {
  const { id = "" } = useParams();
  const query = useQuery({ queryKey: songKeys.detail(id), queryFn: ({ signal }) => songApi.detail(id, signal), enabled: Boolean(id) });
  if (query.isLoading) return <Skeleton className="h-96 w-full" />;
  if (query.isError || !query.data) return <ErrorState message="Unable to load this song." retry={() => void query.refetch()} />;
  const song = query.data.data;
  return <div className="mx-auto max-w-4xl"><Button asChild variant="ghost" className="mb-5"><Link to="/songs"><ArrowLeft className="size-4" />Back to songs</Link></Button><Card><CardContent className="p-6 sm:p-10"><div className="flex flex-col gap-6 sm:flex-row"><span className="grid size-20 shrink-0 place-items-center rounded-3xl bg-primary/12 text-blue-300"><Music2 className="size-9" /></span><div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-400">Song detail</p><h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{song.title}</h1><p className="mt-2 text-lg text-muted">{song.artist}</p><div className="mt-5 flex flex-wrap gap-2">{[song.genre, song.language, song.difficulty, song.defaultKey].filter(Boolean).map((value) => <Badge key={value}>{value}</Badge>)}{song.tags.map((tag) => <Badge key={tag.id} className="border-blue-500/20 text-blue-300">{tag.name}</Badge>)}</div><div className="mt-6 flex flex-wrap gap-2">{song.youtubeVideoId ? <Button asChild><Link to={`/sing/${song.id}`}><Mic className="size-4" />Sing now</Link></Button> : <p className="text-sm text-muted">No karaoke video yet.</p>}{song.youtubeUrl && <Button asChild variant="outline"><a href={song.youtubeUrl} target="_blank" rel="noreferrer">Open on YouTube<ExternalLink className="size-4" /></a></Button>}{song.hasSyncedLyrics && <Badge className="self-center border-fuchsia-500/30 text-fuchsia-300">Synced lyrics</Badge>}</div><p className="mt-7 text-xs text-muted">Added {formatDate(song.createdAt)} · Updated {formatDate(song.updatedAt)}</p></div></div></CardContent></Card></div>;
}
