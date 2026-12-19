import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Library, Plus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { songApi, songKeys } from "@/features/songs/api";
import { Pagination } from "@/features/songs/components/pagination";
import { SearchControls } from "@/features/songs/components/search-controls";
import { SongCard } from "@/features/songs/components/song-card";
import { SongGridSkeleton } from "@/features/songs/components/song-grid-skeleton";
import type { SearchFilters } from "@/features/songs/types";
import { useDebounce } from "@/hooks/use-debounce";

export function CatalogPage() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get("q") ?? "");
  const debounced = useDebounce(search, 300);
  const client = useQueryClient();
  const page = Number(params.get("page") ?? 1);
  const filters = useMemo<SearchFilters>(() => ({
    q: params.get("q") || undefined,
    genre: params.get("genre") || undefined,
    language: params.get("language") || undefined,
    difficulty: params.get("difficulty") || undefined,
    tags: params.get("tag") ? [params.get("tag")!] : undefined,
    sort: params.get("sort") || "recently_added",
    page,
    limit: 18
  }), [page, params]);

  useEffect(() => {
    const current = params.get("q") ?? "";
    if (debounced === current) return;
    const next = new URLSearchParams(params);
    debounced ? next.set("q", debounced) : next.delete("q");
    next.delete("page"); setParams(next, { replace: true });
  }, [debounced, params, setParams]);

  const songs = useQuery({ queryKey: songKeys.catalog(filters), queryFn: ({ signal }) => songApi.catalog(filters, signal), placeholderData: keepPreviousData });
  const songResult = songs.data;
  const tags = useQuery({ queryKey: songKeys.tags, queryFn: songApi.tags });
  const add = useMutation({
    mutationFn: songApi.add,
    onSuccess: async () => { toast.success("Added to your library"); await Promise.all([client.invalidateQueries({ queryKey: songKeys.all }), client.invalidateQueries({ queryKey: ["library"] })]); },
    onError: (error) => toast.error(error.message)
  });
  const updateFilter = (key: string, value?: string) => { const next = new URLSearchParams(params); value ? next.set(key, value) : next.delete(key); next.delete("page"); setParams(next); };

  return <><PageHeader eyebrow="Global catalog" title="Discover songs" description="Search by title, artist, genre or tag. Vietnamese text works with or without accents." action={<Button asChild variant="secondary"><Link to="/library"><Library className="size-4" />My Library</Link></Button>} /><SearchControls search={search} onSearch={setSearch} genre={filters.genre} language={filters.language} difficulty={filters.difficulty} sort={filters.sort} onFilter={updateFilter} /><div className="mb-5 flex flex-col gap-3 text-sm sm:flex-row sm:items-center sm:justify-between"><p className="text-muted">{songResult ? `${songResult.meta.total} songs found` : "Searching catalog..."}</p><div className="w-full sm:w-56"><Select value={params.get("tag") || "all"} onValueChange={(value) => updateFilter("tag", value === "all" ? undefined : value)}><SelectTrigger><SelectValue placeholder="All tags" /></SelectTrigger><SelectContent><SelectItem value="all">All tags</SelectItem>{tags.data?.data.map((tag) => <SelectItem key={tag.id} value={tag.name}>{tag.name}</SelectItem>)}</SelectContent></Select></div></div>{songs.isLoading ? <SongGridSkeleton /> : songs.isError || !songResult ? <ErrorState message="Unable to search the catalog." retry={() => void songs.refetch()} /> : songResult.data.length === 0 ? <EmptyState title="No songs found" description="Try a shorter keyword or clear one of the filters." action={<Button variant="outline" onClick={() => { setSearch(""); setParams({}); }}><Plus className="size-4" />Clear filters</Button>} /> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{songResult.data.map((song) => <SongCard key={song.id} song={song} busy={add.isPending && add.variables === song.id} onAdd={() => add.mutate(song.id)} />)}</div>}<Pagination page={page} totalPages={songResult?.meta.totalPages ?? 0} onPage={(nextPage) => updateFilter("page", String(nextPage))} /></>;
}
