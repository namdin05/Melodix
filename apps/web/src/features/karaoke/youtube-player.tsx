import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { YT_STATE } from "@melodix/shared/youtube";

// Minimal typing for the YouTube IFrame Player API we use.
interface YTPlayer {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  loadVideoById(videoId: string): void;
  destroy(): void;
}
interface YTNamespace {
  Player: new (el: HTMLElement, options: Record<string, unknown>) => YTPlayer;
}
declare global {
  interface Window { YT?: YTNamespace; onYouTubeIframeAPIReady?: () => void; }
}

let apiPromise: Promise<YTNamespace> | null = null;
function loadYouTubeApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  apiPromise ??= new Promise((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      if (window.YT) resolve(window.YT);
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    script.onerror = () => { apiPromise = null; reject(new Error("Unable to load the YouTube player")); };
    document.head.appendChild(script);
  });
  return apiPromise;
}

export interface YouTubePlayerHandle {
  play(): void;
  pause(): void;
  seek(seconds: number): void;
  /** Current position in seconds (0 before the player is ready). */
  currentTime(): number;
  duration(): number;
  state(): number;
}

interface Props {
  videoId: string;
  autoplay?: boolean;
  /** Show YouTube's own controls (solo mode) or hide them (room screen). */
  controls?: boolean;
  onReady?(): void;
  onStateChange?(state: number): void;
  onError?(code: number): void;
  className?: string;
}

export const YouTubePlayer = forwardRef<YouTubePlayerHandle, Props>(function YouTubePlayer(
  { videoId, autoplay = false, controls = true, onReady, onStateChange, onError, className },
  ref
) {
  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const readyRef = useRef(false);
  const callbacks = useRef({ onReady, onStateChange, onError });
  callbacks.current = { onReady, onStateChange, onError };

  useImperativeHandle(ref, () => ({
    play: () => readyRef.current && playerRef.current?.playVideo(),
    pause: () => readyRef.current && playerRef.current?.pauseVideo(),
    seek: (s) => readyRef.current && playerRef.current?.seekTo(s, true),
    currentTime: () => (readyRef.current ? playerRef.current?.getCurrentTime() ?? 0 : 0),
    duration: () => (readyRef.current ? playerRef.current?.getDuration() ?? 0 : 0),
    state: () => (readyRef.current ? playerRef.current?.getPlayerState() ?? YT_STATE.UNSTARTED : YT_STATE.UNSTARTED)
  }), []);

  // Create the player once; later video changes use loadVideoById.
  useEffect(() => {
    let cancelled = false;
    const mount = document.createElement("div");
    hostRef.current?.appendChild(mount);
    loadYouTubeApi().then((YT) => {
      if (cancelled) return;
      playerRef.current = new YT.Player(mount, {
        host: "https://www.youtube-nocookie.com",
        videoId,
        width: "100%",
        height: "100%",
        playerVars: { autoplay: autoplay ? 1 : 0, controls: controls ? 1 : 0, rel: 0, modestbranding: 1, playsinline: 1, iv_load_policy: 3 },
        events: {
          onReady: () => { readyRef.current = true; callbacks.current.onReady?.(); },
          onStateChange: (e: { data: number }) => callbacks.current.onStateChange?.(e.data),
          onError: (e: { data: number }) => callbacks.current.onError?.(e.data)
        }
      });
    }).catch(() => callbacks.current.onError?.(-1));
    return () => {
      cancelled = true;
      readyRef.current = false;
      playerRef.current?.destroy();
      playerRef.current = null;
      mount.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const firstVideo = useRef(videoId);
  useEffect(() => {
    if (videoId === firstVideo.current) return;
    firstVideo.current = videoId;
    if (readyRef.current) playerRef.current?.loadVideoById(videoId);
  }, [videoId]);

  return <div ref={hostRef} className={className ?? "aspect-video w-full overflow-hidden rounded-2xl bg-stage [&>div]:size-full [&_iframe]:size-full"} />;
});

/** Human-readable YouTube error (codes from the IFrame API docs). */
export function youtubeErrorMessage(code: number): string {
  if (code === 101 || code === 150) return "The owner of this video does not allow it to be embedded.";
  if (code === 100) return "This video was removed or is private.";
  if (code === -1) return "The YouTube player could not be loaded. Check your connection or content blockers.";
  return "This video cannot be played.";
}
