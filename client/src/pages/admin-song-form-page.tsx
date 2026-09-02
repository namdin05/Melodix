import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, LoaderCircle, Save } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { ErrorState } from "@/components/error-state";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { songApi, songKeys } from "@/features/songs/api";
import { DIFFICULTIES, GENRES, LANGUAGES, SONG_KEYS, type SongWrite } from "@/features/songs/types";

const empty: SongWrite = { title: "", artist: "", genre: null, language: null, defaultKey: null, difficulty: null, youtubeUrl: null, tagIds: [] };

export function AdminSongFormPage() {
  const { id } = useParams(); const editing = Boolean(id); const navigate = useNavigate(); const client = useQueryClient(); const [form, setForm] = useState<SongWrite>(empty); const [error, setError] = useState("");
  const detail = useQuery({ queryKey: songKeys.detail(id || "new"), queryFn: ({ signal }) => songApi.detail(id!, signal), enabled: editing });
  const tags = useQuery({ queryKey: songKeys.tags, queryFn: songApi.tags });
  useEffect(() => { if (detail.data) { const song = detail.data.data; setForm({ title: song.title, artist: song.artist, genre: song.genre, language: song.language, defaultKey: song.defaultKey, difficulty: song.difficulty, youtubeUrl: song.youtubeUrl, tagIds: song.tags.map((tag) => tag.id) }); } }, [detail.data]);
  const mutation = useMutation({ mutationFn: (input: SongWrite) => editing ? songApi.update(id!, input) : songApi.create(input), onSuccess: async () => { toast.success(editing ? "Song updated" : "Song created"); await Promise.all([client.invalidateQueries({ queryKey: songKeys.all }), client.invalidateQueries({ queryKey: songKeys.adminDashboard })]); navigate("/admin/songs"); }, onError: (reason) => setError(reason.message) });
  const set = <K extends keyof SongWrite>(key: K, value: SongWrite[K]) => setForm((current) => ({ ...current, [key]: value }));
  const submit = (event: FormEvent) => { event.preventDefault(); setError(""); if (!form.title.trim() || !form.artist.trim()) return setError("Song title and artist are required."); if (form.youtubeUrl) { try { const url = new URL(form.youtubeUrl); if (!["http:", "https:"].includes(url.protocol)) throw new Error(); } catch { return setError("YouTube URL must be a valid http(s) URL."); } } mutation.mutate({ ...form, title: form.title.trim(), artist: form.artist.trim(), youtubeUrl: form.youtubeUrl?.trim() || null }); };
  if (editing && detail.isLoading) return <div className="grid min-h-72 place-items-center"><LoaderCircle className="size-7 animate-spin text-primary" /></div>;
  if (editing && detail.isError) return <ErrorState message="Unable to load this song." retry={() => void detail.refetch()} />;
  return <><Button asChild variant="ghost" className="mb-4"><Link to="/admin/songs"><ArrowLeft className="size-4" />Back to songs</Link></Button><PageHeader eyebrow="Catalog editor" title={editing ? "Edit song" : "Create song"} description="Global metadata is visible to every authenticated user." /><Card className="max-w-4xl"><CardContent className="pt-6"><form onSubmit={submit} className="space-y-6"><div className="grid gap-4 sm:grid-cols-2"><Field label="Song title *"><Input value={form.title} onChange={(e) => set("title", e.target.value)} maxLength={200} required /></Field><Field label="Artist *"><Input value={form.artist} onChange={(e) => set("artist", e.target.value)} maxLength={200} required /></Field><Choice label="Genre" value={form.genre} options={GENRES} onChange={(v) => set("genre", v)} /><Choice label="Language" value={form.language} options={LANGUAGES} onChange={(v) => set("language", v)} /><Choice label="Default key" value={form.defaultKey} options={SONG_KEYS} onChange={(v) => set("defaultKey", v)} /><Choice label="Difficulty" value={form.difficulty} options={DIFFICULTIES} onChange={(v) => set("difficulty", v)} /></div><Field label="YouTube URL"><Input type="url" value={form.youtubeUrl || ""} onChange={(e) => set("youtubeUrl", e.target.value || null)} placeholder="https://youtube.com/watch?v=..." /></Field><div><Label>Tags</Label><div className="mt-3 flex flex-wrap gap-2">{tags.data?.data.map((tag) => { const selected = form.tagIds.includes(tag.id); return <Button key={tag.id} type="button" size="sm" variant={selected ? "default" : "outline"} onClick={() => set("tagIds", selected ? form.tagIds.filter((id) => id !== tag.id) : [...form.tagIds, tag.id])}>{tag.name}</Button>; })}</div></div>{error && <p role="alert" className="rounded-xl border border-red-500/20 bg-red-500/5 p-3 text-sm text-red-300">{error}</p>}<div className="flex justify-end gap-3"><Button type="button" variant="outline" onClick={() => navigate("/admin/songs")}>Cancel</Button><Button disabled={mutation.isPending}>{mutation.isPending ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />}{editing ? "Save changes" : "Create song"}</Button></div></form></CardContent></Card></>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) { return <div className="space-y-2"><Label>{label}</Label>{children}</div>; }
function Choice({ label, value, options, onChange }: { label: string; value: string | null; options: string[]; onChange(value: string | null): void }) { return <Field label={label}><Select value={value || "none"} onValueChange={(next) => onChange(next === "none" ? null : next)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">Not set</SelectItem>{options.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}</SelectContent></Select></Field>; }
