import type { LyricsLookupDto } from "../types/karaoke.js";
import { AppError } from "../utils/app-error.js";

// LRCLIB is a free, open database of synced lyrics: https://lrclib.net/docs
const LRCLIB_URL = "https://lrclib.net/api/search";
const TIMEOUT_MS = 8000;

interface LrclibTrack {
  id: number;
  trackName: string;
  artistName: string;
  duration: number | null;
  syncedLyrics: string | null;
  plainLyrics: string | null;
}

export async function lookupLyrics(
  input: { title: string; artist: string; duration?: number | undefined },
  fetchImpl: typeof fetch = fetch
): Promise<LyricsLookupDto[]> {
  const params = new URLSearchParams({ track_name: input.title });
  if (input.artist) params.set("artist_name", input.artist);

  let response: Response;
  try {
    response = await fetchImpl(`${LRCLIB_URL}?${params}`, {
      headers: { "User-Agent": "Melodix/0.1 (karaoke lyrics lookup)" },
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
  } catch {
    throw new AppError(502, "LYRICS_UNAVAILABLE", "Lyrics service is unreachable");
  }
  if (!response.ok) throw new AppError(502, "LYRICS_UNAVAILABLE", "Lyrics service returned an error");

  const tracks = (await response.json()) as LrclibTrack[];
  const results = tracks.slice(0, 20).map((t) => ({
    id: t.id,
    trackName: t.trackName,
    artistName: t.artistName,
    durationSeconds: t.duration ?? null,
    syncedLyrics: t.syncedLyrics ?? null,
    plainLyrics: t.plainLyrics ?? null
  }));
  // Synced results first, then the closest duration when the caller knows it.
  return results.sort((a, b) => {
    if (Boolean(a.syncedLyrics) !== Boolean(b.syncedLyrics)) return a.syncedLyrics ? -1 : 1;
    if (input.duration) {
      return Math.abs((a.durationSeconds ?? 1e9) - input.duration) - Math.abs((b.durationSeconds ?? 1e9) - input.duration);
    }
    return 0;
  });
}
