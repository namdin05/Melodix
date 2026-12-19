import { useCallback, useState } from "react";

const key = (songId: string) => `melodix:lyrics-offset:${songId}`;

// Storage can be unavailable (private browsing, sandboxed frames): the nudge then lasts until reload.
function read(songId: string): number {
  try { return Number(localStorage.getItem(key(songId)) ?? 0) || 0; } catch { return 0; }
}
function write(songId: string, value: number) {
  try {
    if (value) localStorage.setItem(key(songId), String(value)); else localStorage.removeItem(key(songId));
  } catch {
    // Keep the value in memory only.
  }
}

/** Per-device lyric offset nudges (in ms) on top of the song's stored offset. */
export function useLocalLyricsOffset(songId: string) {
  const [offset, setOffset] = useState(() => read(songId));
  const nudge = useCallback((deltaMs: number) => {
    setOffset((current) => {
      const next = Math.max(-10_000, Math.min(10_000, current + deltaMs));
      write(songId, next);
      return next;
    });
  }, [songId]);
  const reset = useCallback(() => { write(songId, 0); setOffset(0); }, [songId]);
  return { offset, nudge, reset };
}
