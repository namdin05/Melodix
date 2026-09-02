import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock3, Headphones, Search, Star, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { songApi, songKeys } from "@/features/songs/api";
import { SongCard } from "@/features/songs/components/song-card";
import { SongGridSkeleton } from "@/features/songs/components/song-grid-skeleton";
import type { SearchFilters } from "@/features/songs/types";
import { useDebounce } from "@/hooks/use-debounce";

type QuickFilter = "favorite" | "easy" | "Vietnamese" | "English" | "Male" | "Female" | "Duet" | "recent";
const buttons: Array<[QuickFilter, string]> = [["favorite", "Favorite"], ["easy", "Easy"], ["Vietnamese", "Vietnamese"], ["English", "English"], ["Male", "Male Key"], ["Female", "Female Key"], ["Duet", "Duet"], ["recent", "Recently Sung"]];

export function QuickPickPage() {
  const [search, setSearch] = useState("");
  const [active, setActive] = useState<QuickFilter[]>([]);
  const debounced = useDebounce(search);
  const client = useQueryClient();
  const filters = useMemo<SearchFilters>(() => ({
    q: debounced || undefined,
    favorite: active.includes("favorite") || undefined,
    difficulty: active.includes("easy") ? "easy" : undefined,
    language: active.includes("Vietnamese") ? "Vietnamese" : active.includes("English") ? "English" : undefined,
    key: active.includes("Male") ? "Male" : active.includes("Female") ? "Female" : undefined,
    tags: active.includes("Duet") ? ["Song ca"] : undefined,
    sort: active.includes("recent") ? "recently_sung" : "favorites_first",
    page: 1,
    limit: 30
  }), [active, debounced]);
  const query = useQuery({ queryKey: songKeys.library(filters), queryFn: ({ signal }) => songApi.library(filters, signal), placeholderData: keepPreviousData });
  const result = query.data;
  const mark = useMutation({ mutationFn: songApi.markSung, onSuccess: async () => { toast.success("Marked as sung — have a great performance!"); await client.invalidateQueries({ queryKey: ["library"] }); }, onError: (e) => toast.error(e.message) });
  const favorite = useMutation({ mutationFn: ({ id, value }: { id: string; value: boolean }) => songApi.updatePersonal(id, { favorite: value }), onSuccess: async () => client.invalidateQueries({ queryKey: ["library"] }) });
  const toggle = (value: QuickFilter) => setActive((current) => current.includes(value) ? current.filter((item) => item !== value) : [...current.filter((item) => !(value === "Vietnamese" && item === "English") && !(value === "English" && item === "Vietnamese") && !(value === "Male" && item === "Female") && !(value === "Female" && item === "Male")), value]);

  return <div className="mx-auto max-w-5xl"><div className="mb-8 text-center"><span className="mx-auto grid size-14 place-items-center rounded-2xl bg-primary/15 text-blue-300"><Headphones className="size-7" /></span><p className="mt-5 text-xs font-semibold uppercase tracking-[0.22em] text-blue-400">Karaoke mode</p><h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">What are you singing next?</h1></div><div className="relative"><Search className="absolute left-5 top-1/2 size-6 -translate-y-1/2 text-muted" /><Input value={search} onChange={(e) => setSearch(e.target.value)} autoFocus placeholder="Search songs or artists..." className="h-16 rounded-2xl pl-14 pr-14 text-lg shadow-[0_14px_50px_rgb(0_0_0/0.3)]" />{search && <Button variant="ghost" size="icon" className="absolute right-2 top-3" onClick={() => setSearch("")}><X className="size-5" /></Button>}</div><div className="my-5 flex flex-wrap justify-center gap-2">{buttons.map(([id, label]) => <Button key={id} size="sm" variant={active.includes(id) ? "default" : "outline"} onClick={() => toggle(id)}>{id === "favorite" && <Star className="size-4" />}{id === "recent" && <Clock3 className="size-4" />}{label}</Button>)}</div><p className="mb-4 text-center text-sm text-muted">{result ? `${result.meta.total} ready-to-sing songs` : "Searching your library..."}</p>{query.isLoading ? <SongGridSkeleton count={4} /> : query.isError || !result ? <ErrorState retry={() => void query.refetch()} /> : result.data.length === 0 ? <EmptyState title="No song matches this pick" description="Try clearing a filter, or add more songs to your library." action={<Button asChild><Link to="/songs">Discover songs</Link></Button>} /> : <div className="grid gap-4 md:grid-cols-2">{result.data.map((song) => <SongCard key={song.userSongId} song={song} library busy={mark.isPending || favorite.isPending} onMarkSung={() => mark.mutate(song.id)} onFavorite={() => favorite.mutate({ id: song.id, value: !song.favorite })} />)}</div>}</div>;
}
