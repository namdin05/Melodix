import { type RefObject, useEffect, useRef, useState } from "react";
import { YT_STATE } from "@melodix/shared/youtube";
import type { YouTubePlayerHandle } from "./youtube-player";

/**
 * Smooth song position in ms. The player is sampled every 250 ms and the value is
 * interpolated with requestAnimationFrame in between, so lyrics sweep without jitter.
 */
export function usePlaybackClock(player: RefObject<YouTubePlayerHandle | null>, enabled = true) {
  const [positionMs, setPositionMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const anchor = useRef({ ms: 0, at: 0, playing: false });

  useEffect(() => {
    if (!enabled) return;
    let frame = 0;
    const sample = () => {
      const p = player.current;
      if (!p) return;
      const isPlaying = p.state() === YT_STATE.PLAYING;
      anchor.current = { ms: p.currentTime() * 1000, at: performance.now(), playing: isPlaying };
      setPlaying(isPlaying);
    };
    const tick = () => {
      const a = anchor.current;
      setPositionMs(a.playing ? a.ms + (performance.now() - a.at) : a.ms);
      frame = requestAnimationFrame(tick);
    };
    sample();
    const interval = window.setInterval(sample, 250);
    frame = requestAnimationFrame(tick);
    return () => { window.clearInterval(interval); cancelAnimationFrame(frame); };
  }, [player, enabled]);

  return { positionMs, playing };
}
