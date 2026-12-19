import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { PageHeader } from "@/components/page-header";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { songApi, songKeys } from "@/features/songs/api";
import { Pagination } from "@/features/songs/components/pagination";
import { SearchControls } from "@/features/songs/components/search-controls";
import { SongCard } from "@/features/songs/components/song-card";
import { SongGridSkeleton } from "@/features/songs/components/song-grid-skeleton";
import type { SearchFilters, Song } from "@/features/songs/types";
import { useDebounce } from "@/hooks/use-debounce";

export function AdminSongsPage() {
  const [params, setParams] = useSearchParams(); const [search, setSearch] = useState(params.get("q") ?? ""); const [deleting, setDeleting] = useState<Song | null>(null); const debounced = useDebounce(search); const client = useQueryClient(); const page = Number(params.get("page") ?? 1);
  const filters = useMemo<SearchFilters>(() => ({ q: params.get("q") || undefined, genre: params.get("genre") || undefined, language: params.get("language") || undefined, difficulty: params.get("difficulty") || undefined, sort: params.get("sort") || "recently_added", page, limit: 18 }), [page, params]);
  useEffect(() => { const current = params.get("q") ?? ""; if (current === debounced) return; const next = new URLSearchParams(params); debounced ? next.set("q", debounced) : next.delete("q"); next.delete("page"); setParams(next, { replace: true }); }, [debounced, params, setParams]);
  const query = useQuery({ queryKey: songKeys.catalog(filters), queryFn: ({ signal }) => songApi.catalog(filters, signal), placeholderData: keepPreviousData });
  const result = query.data;
  const remove = useMutation({ mutationFn: songApi.delete, onSuccess: async () => { toast.success("Song deleted from the catalog"); setDeleting(null); await Promise.all([client.invalidateQueries({ queryKey: songKeys.all }), client.invalidateQueries({ queryKey: ["library"] }), client.invalidateQueries({ queryKey: songKeys.adminDashboard })]); }, onError: (e) => toast.error(e.message) });
  const updateFilter = (key: string, value?: string) => { const next = new URLSearchParams(params); value ? next.set(key, value) : next.delete(key); next.delete("page"); setParams(next); };
  return <><PageHeader eyebrow="Global catalog" title="Manage Songs" description="Create, edit and delete the catalog shared by all users." action={<Button asChild><Link to="/admin/songs/new"><Plus className="size-4" />Create song</Link></Button>} /><SearchControls search={search} onSearch={setSearch} genre={filters.genre} language={filters.language} difficulty={filters.difficulty} sort={filters.sort} onFilter={updateFilter} />{query.isLoading ? <SongGridSkeleton /> : query.isError || !result ? <ErrorState retry={() => void query.refetch()} /> : result.data.length === 0 ? <EmptyState title="No songs found" description="Adjust the search or create a new catalog song." /> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{result.data.map((song) => <SongCard key={song.id} song={song} admin onDelete={() => setDeleting(song)} />)}</div>}<Pagination page={page} totalPages={result?.meta.totalPages ?? 0} onPage={(next) => updateFilter("page", String(next))} /><AlertDialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete “{deleting?.title}”?</AlertDialogTitle><AlertDialogDescription>Deleting this global song will also remove it from every user's karaoke library, including personal notes and singing history. This cannot be undone.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction disabled={remove.isPending} onClick={() => deleting && remove.mutate(deleting.id)}>Delete everywhere</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></>;
}
