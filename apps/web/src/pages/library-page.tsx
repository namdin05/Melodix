import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Save } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { PageHeader } from "@/components/page-header";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { songApi, songKeys } from "@/features/songs/api";
import { Pagination } from "@/features/songs/components/pagination";
import { SearchControls } from "@/features/songs/components/search-controls";
import { SongCard } from "@/features/songs/components/song-card";
import { SongGridSkeleton } from "@/features/songs/components/song-grid-skeleton";
import { SONG_KEYS, type LibrarySong, type SearchFilters } from "@/features/songs/types";
import { useDebounce } from "@/hooks/use-debounce";

export function LibraryPage() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get("q") ?? "");
  const [editing, setEditing] = useState<LibrarySong | null>(null);
  const [removing, setRemoving] = useState<LibrarySong | null>(null);
  const debounced = useDebounce(search);
  const client = useQueryClient();
  const page = Number(params.get("page") ?? 1);
  const filters = useMemo<SearchFilters>(() => ({ q: params.get("q") || undefined, genre: params.get("genre") || undefined, language: params.get("language") || undefined, difficulty: params.get("difficulty") || undefined, key: params.get("key") || undefined, favorite: params.get("favorite") === "true" ? true : undefined, sort: params.get("sort") || "recently_added", page, limit: 18 }), [page, params]);
  useEffect(() => { const current = params.get("q") ?? ""; if (current === debounced) return; const next = new URLSearchParams(params); debounced ? next.set("q", debounced) : next.delete("q"); next.delete("page"); setParams(next, { replace: true }); }, [debounced, params, setParams]);
  const query = useQuery({ queryKey: songKeys.library(filters), queryFn: ({ signal }) => songApi.library(filters, signal), placeholderData: keepPreviousData });
  const result = query.data;
  const invalidate = () => Promise.all([client.invalidateQueries({ queryKey: ["library"] }), client.invalidateQueries({ queryKey: songKeys.all })]);
  const mark = useMutation({ mutationFn: songApi.markSung, onSuccess: async () => { toast.success("Marked as sung"); await invalidate(); }, onError: (e) => toast.error(e.message) });
  const favorite = useMutation({ mutationFn: ({ id, value }: { id: string; value: boolean }) => songApi.updatePersonal(id, { favorite: value }), onSuccess: invalidate, onError: (e) => toast.error(e.message) });
  const remove = useMutation({ mutationFn: songApi.remove, onSuccess: async () => { setRemoving(null); toast.success("Removed from your library"); await invalidate(); }, onError: (e) => toast.error(e.message) });
  const save = useMutation({ mutationFn: ({ id, preferredKey, personalNote }: { id: string; preferredKey: string | null; personalNote: string | null }) => songApi.updatePersonal(id, { preferredKey, personalNote }), onSuccess: async () => { setEditing(null); toast.success("Personal info saved"); await invalidate(); }, onError: (e) => toast.error(e.message) });
  const updateFilter = (key: string, value?: string) => { const next = new URLSearchParams(params); value ? next.set(key, value) : next.delete(key); next.delete("page"); setParams(next); };

  return <><PageHeader eyebrow="Personal collection" title="My Library" description="Only the songs you chose, with your own key, notes and singing history." action={<Button asChild variant="secondary"><Link to="/songs"><BookOpen className="size-4" />Discover songs</Link></Button>} /><SearchControls library search={search} onSearch={setSearch} genre={filters.genre} language={filters.language} difficulty={filters.difficulty} sort={filters.sort} onFilter={updateFilter} /><div className="mb-5 flex flex-wrap gap-2"><Button size="sm" variant={filters.favorite ? "default" : "outline"} onClick={() => updateFilter("favorite", filters.favorite ? undefined : "true")}>Favorites</Button><div className="w-44"><Select value={filters.key || "all"} onValueChange={(value) => updateFilter("key", value === "all" ? undefined : value)}><SelectTrigger className="h-9"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Any key</SelectItem>{SONG_KEYS.map((key) => <SelectItem key={key} value={key}>{key}</SelectItem>)}</SelectContent></Select></div></div>{query.isLoading ? <SongGridSkeleton /> : query.isError || !result ? <ErrorState message="Unable to load your library." retry={() => void query.refetch()} /> : result.data.length === 0 ? <EmptyState title="Your karaoke library is empty" description="Discover songs and add the ones you love singing." action={<Button asChild><Link to="/songs">Discover Songs</Link></Button>} /> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{result.data.map((song) => <SongCard key={song.userSongId} song={song} library busy={mark.isPending || favorite.isPending || remove.isPending} onMarkSung={() => mark.mutate(song.id)} onFavorite={() => favorite.mutate({ id: song.id, value: !song.favorite })} onEditPersonal={() => setEditing(song)} onRemove={() => setRemoving(song)} />)}</div>}<Pagination page={page} totalPages={result?.meta.totalPages ?? 0} onPage={(next) => updateFilter("page", String(next))} /><PersonalDialog song={editing} onClose={() => setEditing(null)} saving={save.isPending} onSave={(preferredKey, personalNote) => editing && save.mutate({ id: editing.id, preferredKey, personalNote })} /><AlertDialog open={Boolean(removing)} onOpenChange={(open) => !open && setRemoving(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Remove “{removing?.title}”?</AlertDialogTitle><AlertDialogDescription>This removes your favorite, personal note and singing history for this song. The global song remains available.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction disabled={remove.isPending} onClick={() => removing && remove.mutate(removing.id)}>Remove</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></>;
}

function PersonalDialog({ song, onClose, onSave, saving }: { song: LibrarySong | null; onClose(): void; onSave(key: string | null, note: string | null): void; saving: boolean }) {
  const [key, setKey] = useState("none"); const [note, setNote] = useState("");
  useEffect(() => { if (song) { setKey(song.preferredKey || "none"); setNote(song.personalNote || ""); } }, [song]);
  const submit = (event: FormEvent) => { event.preventDefault(); onSave(key === "none" ? null : key, note.trim() || null); };
  return <Dialog open={Boolean(song)} onOpenChange={(open) => !open && onClose()}><DialogContent><DialogHeader><DialogTitle>Personal info</DialogTitle><DialogDescription>{song?.title} · {song?.artist}</DialogDescription></DialogHeader><form onSubmit={submit} className="mt-5 space-y-4"><div className="space-y-2"><Label>Preferred key</Label><Select value={key} onValueChange={setKey}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">Use catalog key</SelectItem>{SONG_KEYS.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select></div><div className="space-y-2"><Label htmlFor="personal-note">Personal note</Label><Textarea id="personal-note" maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Điệp khúc hơi cao, nên hạ 1 tone..." /><p className="text-right text-xs text-muted">{note.length}/2000</p></div><DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button disabled={saving}><Save className="size-4" />Save</Button></DialogFooter></form></DialogContent></Dialog>;
}
