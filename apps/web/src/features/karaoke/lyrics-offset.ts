import { useCallback, useState } from "react";

const key = (songId: string) => `melodix:lyrics-offset:${songId}`;

/** Per-device lyric offset nudges (in ms) on top of the song's stored offset. */
export function useLocalLyricsOffset(songId: string) {
  const [offset, setOffset] = useState(() => Number(localStorage.getItem(key(songId)) ?? 0) || 0);
  const nudge = useCallback((deltaMs: number) => {
    setOffset((current) => {
      const next = Math.max(-10_000, Math.min(10_000, current + deltaMs));
      if (next) localStorage.setItem(key(songId), String(next)); else localStorage.removeItem(key(songId));
      return next;
    });
  }, [songId]);
  const reset = useCallback(() => { localStorage.removeItem(key(songId)); setOffset(0); }, [songId]);
  return { offset, nudge, reset };
}
