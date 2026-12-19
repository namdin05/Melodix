import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@melodix/shared/api-client";
import type { Song } from "@melodix/shared/types";
import { youtubeThumbnail } from "@melodix/shared/youtube";
import { LoaderCircle, Music, Plus, Search } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDebounce } from "@/hooks/use-debounce";
import { api } from "@/lib/api-client";

/** Search playable songs (catalog or own library) and add them to a room queue. */
export function SongPicker({ onPick, pendingId }: { onPick(song: Song): void; pendingId?: string | null }) {
  const [q, setQ] = useState("");
  const [source, setSource] = useState<"catalog" | "library">("catalog");
  const debounced = useDebounce(q, 250);
  const filters = { q: debounced, playable: true, limit: 20 };
  const results = useQuery({
    queryKey: source === "catalog" ? queryKeys.catalog(filters) : queryKeys.library(filters),
    queryFn: ({ signal }) => (source === "catalog" ? api.songs.catalog(filters, signal) : api.library.list(filters, signal))
  });

  return <div className="space-y-3">
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title, artist, tag… (no accents needed)" className="pl-9" aria-label="Search songs" />
    </div>
    <div className="flex gap-2 text-sm">
      {(["catalog", "library"] as const).map((s) => <Button key={s} size="sm" variant={source === s ? "default" : "outline"} onClick={() => setSource(s)}>{s === "catalog" ? "All songs" : "My library"}</Button>)}
    </div>
    {results.isLoading && <div className="grid place-items-center py-6"><LoaderCircle className="size-5 animate-spin text-primary" /></div>}
    {results.data && results.data.data.length === 0 && <p className="py-4 text-center text-sm text-muted">No karaoke-ready songs match. Only songs with a YouTube video can be queued.</p>}
    <ul className="divide-y divide-border">
      {results.data?.data.map((song) => <li key={song.id} className="flex items-center gap-3 py-2">
        {song.youtubeVideoId && <Thumbnail key={song.youtubeVideoId} videoId={song.youtubeVideoId} />}
        <div className="min-w-0 flex-1"><p className="truncate font-medium">{song.title}</p><p className="truncate text-xs text-muted">{song.artist}{song.hasSyncedLyrics ? " · lyrics" : ""}</p></div>
        <Button size="sm" onClick={() => onPick(song)} disabled={pendingId === song.id} aria-label={`Add ${song.title}`}>
          {pendingId === song.id ? <LoaderCircle className="size-4 animate-spin" /> : <Plus className="size-4" />}Add
        </Button>
      </li>)}
    </ul>
  </div>;
}

/** The video's thumbnail, or a note icon when the image cannot load (offline, blocked or removed). */
function Thumbnail({ videoId }: { videoId: string }) {
  const [failed, setFailed] = useState(false);
  const box = "h-10 w-16 shrink-0 rounded-md bg-surface-raised";
  if (failed) return <div className={`${box} grid place-items-center`} aria-hidden="true"><Music className="size-4 text-muted" /></div>;
  return <img src={youtubeThumbnail(videoId, "default")} alt="" onError={() => setFailed(true)} className={`${box} object-cover`} loading="lazy" />;
}
