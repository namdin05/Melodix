import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { parseLrc } from "@melodix/shared/lrc";
import type { LyricsLookupResult } from "@melodix/shared/types";
import { extractYoutubeVideoId, youtubeKaraokeSearchUrl } from "@melodix/shared/youtube";
import { ArrowLeft, ExternalLink, LoaderCircle, Save, Search } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { songApi, songKeys } from "@/features/songs/api";
import { DIFFICULTIES, GENRES, LANGUAGES, SONG_KEYS, type SongWrite } from "@/features/songs/types";
import { api } from "@/lib/api-client";

const empty: SongWrite = {
  title: "", artist: "", genre: null, language: null, defaultKey: null, difficulty: null,
  youtubeUrl: null, lyricsLrc: null, lyricsOffsetMs: 0, tagIds: []
};

export function AdminSongFormPage() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const client = useQueryClient();
  const [form, setForm] = useState<SongWrite>(empty);
  const [error, setError] = useState("");
  const detail = useQuery({ queryKey: songKeys.detail(id || "new"), queryFn: ({ signal }) => songApi.detail(id!, signal), enabled: editing });
  const tags = useQuery({ queryKey: songKeys.tags, queryFn: songApi.tags });

  useEffect(() => {
    if (!detail.data) return;
    const song = detail.data.data;
    setForm({
      title: song.title, artist: song.artist, genre: song.genre, language: song.language, defaultKey: song.defaultKey,
      difficulty: song.difficulty, youtubeUrl: song.youtubeUrl, lyricsLrc: song.lyricsLrc, lyricsOffsetMs: song.lyricsOffsetMs,
      tagIds: song.tags.map((tag) => tag.id)
    });
  }, [detail.data]);

  const mutation = useMutation({
    mutationFn: (input: SongWrite) => (editing ? songApi.update(id!, input) : songApi.create(input)),
    onSuccess: async () => {
      toast.success(editing ? "Song updated" : "Song created");
      await Promise.all([client.invalidateQueries({ queryKey: songKeys.all }), client.invalidateQueries({ queryKey: songKeys.adminDashboard })]);
      navigate("/admin/songs");
    },
    onError: (reason) => setError(reason.message)
  });

  const set = <K extends keyof SongWrite>(key: K, value: SongWrite[K]) => setForm((current) => ({ ...current, [key]: value }));
  const videoId = extractYoutubeVideoId(form.youtubeUrl);
  const lrcLines = parseLrc(form.lyricsLrc).lines.length;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (!form.title.trim() || !form.artist.trim()) return setError("Song title and artist are required.");
    if (form.youtubeUrl?.trim() && !videoId) return setError("YouTube link must point to a single video.");
    if (form.lyricsLrc?.trim() && lrcLines === 0) return setError("Lyrics must be in LRC format, e.g. [00:12.50]First line.");
    mutation.mutate({ ...form, title: form.title.trim(), artist: form.artist.trim(), youtubeUrl: form.youtubeUrl?.trim() || null, lyricsLrc: form.lyricsLrc?.trim() || null });
  };

  if (editing && detail.isLoading) return <div className="grid min-h-72 place-items-center"><LoaderCircle className="size-7 animate-spin text-primary" /></div>;
  if (editing && detail.isError) return <ErrorState message="Unable to load this song." retry={() => void detail.refetch()} />;

  return <>
    <Button asChild variant="ghost" className="mb-4"><Link to="/admin/songs"><ArrowLeft className="size-4" />Back to songs</Link></Button>
    <PageHeader eyebrow="Catalog editor" title={editing ? "Edit song" : "Create song"} description="Global metadata is visible to every authenticated user. A song becomes singable once it has a YouTube karaoke video." />
    <Card className="max-w-4xl"><CardContent className="pt-6">
      <form onSubmit={submit} className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Song title *"><Input value={form.title} onChange={(e) => set("title", e.target.value)} maxLength={200} required /></Field>
          <Field label="Artist *"><Input value={form.artist} onChange={(e) => set("artist", e.target.value)} maxLength={200} required /></Field>
          <Choice label="Genre" value={form.genre} options={GENRES} onChange={(v) => set("genre", v)} />
          <Choice label="Language" value={form.language} options={LANGUAGES} onChange={(v) => set("language", v)} />
          <Choice label="Default key" value={form.defaultKey} options={SONG_KEYS} onChange={(v) => set("defaultKey", v)} />
          <Choice label="Difficulty" value={form.difficulty} options={DIFFICULTIES} onChange={(v) => set("difficulty", v)} />
        </div>

        <section className="space-y-3 rounded-2xl border border-border p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label htmlFor="youtube-url">Karaoke video (YouTube)</Label>
            {form.title && <a className="flex items-center gap-1 text-xs text-blue-300 hover:underline" href={youtubeKaraokeSearchUrl(form.title, form.artist)} target="_blank" rel="noreferrer">Search YouTube for a karaoke version<ExternalLink className="size-3" /></a>}
          </div>
          <Input id="youtube-url" value={form.youtubeUrl || ""} onChange={(e) => set("youtubeUrl", e.target.value || null)} placeholder="https://www.youtube.com/watch?v=… or https://youtu.be/…" />
          {form.youtubeUrl && !videoId && <p className="text-xs text-amber-300">This does not look like a YouTube video link.</p>}
          {videoId && <div className="aspect-video max-w-md overflow-hidden rounded-xl bg-black">
            <iframe className="size-full" src={`https://www.youtube-nocookie.com/embed/${videoId}`} title="Video preview" allow="encrypted-media; picture-in-picture" allowFullScreen />
          </div>}
          <p className="text-xs text-muted">Pick a video whose owner allows embedding; otherwise it will not play inside Melodix.</p>
        </section>

        <LyricsEditor
          title={form.title}
          artist={form.artist}
          value={form.lyricsLrc}
          offsetMs={form.lyricsOffsetMs}
          onChange={(v) => set("lyricsLrc", v)}
          onOffsetChange={(v) => set("lyricsOffsetMs", v)}
          lineCount={lrcLines}
        />

        <div><Label>Tags</Label><div className="mt-3 flex flex-wrap gap-2">{tags.data?.data.map((tag) => {
          const selected = form.tagIds.includes(tag.id);
          return <Button key={tag.id} type="button" size="sm" variant={selected ? "default" : "outline"} onClick={() => set("tagIds", selected ? form.tagIds.filter((t) => t !== tag.id) : [...form.tagIds, tag.id])}>{tag.name}</Button>;
        })}</div></div>
        {error && <p role="alert" className="rounded-xl border border-red-500/20 bg-red-500/5 p-3 text-sm text-red-300">{error}</p>}
        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={() => navigate("/admin/songs")}>Cancel</Button>
          <Button disabled={mutation.isPending}>{mutation.isPending ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />}{editing ? "Save changes" : "Create song"}</Button>
        </div>
      </form>
    </CardContent></Card>
  </>;
}

function LyricsEditor({ title, artist, value, offsetMs, onChange, onOffsetChange, lineCount }: {
  title: string; artist: string; value: string | null; offsetMs: number; lineCount: number;
  onChange(value: string | null): void; onOffsetChange(value: number): void;
}) {
  const [results, setResults] = useState<LyricsLookupResult[] | null>(null);
  const lookup = useMutation({
    mutationFn: () => api.admin.lookupLyrics({ title, artist }),
    onSuccess: (r) => setResults(r.data),
    onError: (e) => toast.error(e.message)
  });

  return <section className="space-y-3 rounded-2xl border border-border p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Label htmlFor="lyrics">Synced lyrics (LRC)</Label>
      <Button type="button" size="sm" variant="outline" disabled={!title.trim() || lookup.isPending} onClick={() => lookup.mutate()}>
        {lookup.isPending ? <LoaderCircle className="size-4 animate-spin" /> : <Search className="size-4" />}Find on LRCLIB
      </Button>
    </div>
    {results && <div className="max-h-56 space-y-1 overflow-y-auto rounded-xl border border-border p-2">
      {results.length === 0 && <p className="p-2 text-sm text-muted">No lyrics found. Paste LRC text below instead.</p>}
      {results.map((r) => <button key={r.id} type="button" disabled={!r.syncedLyrics} onClick={() => { onChange(r.syncedLyrics); setResults(null); }}
        className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-white/5 disabled:opacity-40">
        <span className="min-w-0 truncate">{r.trackName} — <span className="text-muted">{r.artistName}</span></span>
        <span className="shrink-0 text-xs text-muted">{r.durationSeconds ? `${Math.floor(r.durationSeconds / 60)}:${String(Math.round(r.durationSeconds % 60)).padStart(2, "0")}` : ""} {r.syncedLyrics ? "synced" : "text only"}</span>
      </button>)}
    </div>}
    <Textarea id="lyrics" value={value ?? ""} onChange={(e) => onChange(e.target.value || null)} rows={8} className="font-mono text-xs" placeholder={"[00:12.50]First line\n[00:17.30]Second line"} />
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <span className="text-muted">{lineCount} timed lines</span>
      <Label htmlFor="offset" className="ml-auto">Offset (ms)</Label>
      <Input id="offset" type="number" step={100} min={-30000} max={30000} value={offsetMs} onChange={(e) => onOffsetChange(Math.max(-30000, Math.min(30000, Math.round(Number(e.target.value) || 0))))} className="w-28" />
    </div>
    <p className="text-xs text-muted">Positive offset shows lyrics earlier. Karaoke videos often have an intro that differs from the original recording: test on the Sing page and adjust.</p>
  </section>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) { return <div className="space-y-2"><Label>{label}</Label>{children}</div>; }
function Choice({ label, value, options, onChange }: { label: string; value: string | null; options: string[]; onChange(value: string | null): void }) {
  return <Field label={label}><Select value={value || "none"} onValueChange={(next) => onChange(next === "none" ? null : next)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">Not set</SelectItem>{options.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}</SelectContent></Select></Field>;
}
