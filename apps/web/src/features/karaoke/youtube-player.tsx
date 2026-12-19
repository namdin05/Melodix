import { YT_STATE } from "@melodix/shared/youtube";
import { Pause, Play } from "lucide-react";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { isMock } from "@/lib/config";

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
  /** Song name, shown by the silent preview. */
  title?: string;
  /**
   * When YouTube cannot load (blocked network, sandboxed frame), play a silent preview that
   * keeps time instead of failing, so lyrics and the queue still move. On in mock mode.
   */
  previewWhenBlocked?: boolean;
  onReady?(): void;
  onStateChange?(state: number): void;
  onError?(code: number): void;
  className?: string;
}

/** Length of the silent preview: the demo lyrics run to 3:30. */
const PREVIEW_SECONDS = 220;
/** How long to wait for YouTube before switching to the preview. */
const READY_TIMEOUT_MS = 10_000;

const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

export const YouTubePlayer = forwardRef<YouTubePlayerHandle, Props>(function YouTubePlayer(
  { videoId, autoplay = false, controls = true, title, previewWhenBlocked = isMock, onReady, onStateChange, onError, className },
  ref
) {
  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const readyRef = useRef(false);
  const callbacks = useRef({ onReady, onStateChange, onError, autoplay });
  callbacks.current = { onReady, onStateChange, onError, autoplay };

  // Silent preview: a clock that behaves like the player (play, pause, seek, end).
  const [preview, setPreview] = useState(false);
  const previewRef = useRef(false);
  const clock = useRef({ offset: 0, startedAt: 0, playing: false, started: false, ended: false });
  const [, setTick] = useState(0);
  const redraw = () => setTick((tick) => tick + 1);
  const position = () => {
    const c = clock.current;
    return Math.min(PREVIEW_SECONDS, c.playing ? c.offset + (performance.now() - c.startedAt) / 1000 : c.offset);
  };
  const previewPlay = () => {
    const c = clock.current;
    if (c.playing) return;
    if (c.ended) c.offset = 0;
    Object.assign(c, { startedAt: performance.now(), playing: true, started: true, ended: false });
    callbacks.current.onStateChange?.(YT_STATE.PLAYING);
    redraw();
  };
  const previewPause = () => {
    const c = clock.current;
    if (!c.playing) return;
    Object.assign(c, { offset: position(), playing: false });
    callbacks.current.onStateChange?.(YT_STATE.PAUSED);
    redraw();
  };
  const previewSeek = (seconds: number) => {
    Object.assign(clock.current, { offset: Math.max(0, Math.min(PREVIEW_SECONDS, seconds)), startedAt: performance.now(), ended: false });
    redraw();
  };
  const previewState = () => {
    const c = clock.current;
    return c.ended ? YT_STATE.ENDED : c.playing ? YT_STATE.PLAYING : c.started ? YT_STATE.PAUSED : YT_STATE.CUED;
  };
  const enterPreview = () => {
    if (previewRef.current) return;
    playerRef.current?.destroy();
    playerRef.current = null;
    previewRef.current = true;
    readyRef.current = true;
    clock.current = { offset: 0, startedAt: 0, playing: false, started: false, ended: false };
    setPreview(true);
    callbacks.current.onReady?.();
    if (callbacks.current.autoplay) previewPlay();
  };

  useImperativeHandle(ref, () => ({
    play: () => (previewRef.current ? previewPlay() : readyRef.current && playerRef.current?.playVideo()),
    pause: () => (previewRef.current ? previewPause() : readyRef.current && playerRef.current?.pauseVideo()),
    seek: (s) => (previewRef.current ? previewSeek(s) : readyRef.current && playerRef.current?.seekTo(s, true)),
    currentTime: () => (previewRef.current ? position() : readyRef.current ? playerRef.current?.getCurrentTime() ?? 0 : 0),
    duration: () => (previewRef.current ? PREVIEW_SECONDS : readyRef.current ? playerRef.current?.getDuration() ?? 0 : 0),
    state: () => (previewRef.current ? previewState() : readyRef.current ? playerRef.current?.getPlayerState() ?? YT_STATE.UNSTARTED : YT_STATE.UNSTARTED)
    // The handle only reads refs, so it never needs rebuilding.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);

  // Create the player once; later video changes use loadVideoById.
  useEffect(() => {
    let cancelled = false;
    const mount = document.createElement("div");
    hostRef.current?.appendChild(mount);
    const timeout = previewWhenBlocked
      ? window.setTimeout(() => { if (!cancelled && !readyRef.current) enterPreview(); }, READY_TIMEOUT_MS)
      : undefined;
    loadYouTubeApi().then((YT) => {
      if (cancelled || previewRef.current) return;
      playerRef.current = new YT.Player(mount, {
        host: "https://www.youtube-nocookie.com",
        videoId,
        width: "100%",
        height: "100%",
        playerVars: { autoplay: autoplay ? 1 : 0, controls: controls ? 1 : 0, rel: 0, modestbranding: 1, playsinline: 1, iv_load_policy: 3 },
        events: {
          onReady: () => { readyRef.current = true; window.clearTimeout(timeout); callbacks.current.onReady?.(); },
          onStateChange: (e: { data: number }) => callbacks.current.onStateChange?.(e.data),
          onError: (e: { data: number }) => callbacks.current.onError?.(e.data)
        }
      });
    }).catch(() => {
      if (cancelled) return;
      if (previewWhenBlocked) enterPreview();
      else callbacks.current.onError?.(-1);
    });
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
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
    if (previewRef.current) {
      // Like loadVideoById: start the next song from the top.
      clock.current = { offset: 0, startedAt: 0, playing: false, started: false, ended: false };
      previewPlay();
    } else if (readyRef.current) {
      playerRef.current?.loadVideoById(videoId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId]);

  // While the preview plays: redraw the time and report the end of the song.
  const previewPlaying = preview && clock.current.playing;
  useEffect(() => {
    if (!previewPlaying) return;
    const id = window.setInterval(() => {
      const c = clock.current;
      if (c.playing && position() >= PREVIEW_SECONDS) {
        Object.assign(c, { offset: PREVIEW_SECONDS, playing: false, ended: true });
        callbacks.current.onStateChange?.(YT_STATE.ENDED);
      }
      redraw();
    }, 250);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewPlaying]);

  const box = className ?? "aspect-video w-full overflow-hidden rounded-2xl bg-stage [&>div]:size-full [&_iframe]:size-full";
  // Distinct keys: the preview must not reuse the node that holds YouTube's mount point.
  if (!preview) return <div key="youtube" ref={hostRef} className={box} />;

  const seconds = position();
  const playing = clock.current.playing;
  return <div key="preview" className={box}>
    <div className={`relative flex size-full flex-col items-center justify-center gap-4 overflow-hidden bg-stage px-6 pt-6 text-center text-stage-ink ${controls ? "pb-16" : "pb-6"}`}>
      <div aria-hidden="true" className="flex h-12 items-end gap-1.5">
        {[0, 1, 2, 3, 4].map((i) => <span key={i} className="eq-bar w-2.5 rounded-full bg-highlight" style={{ animationDelay: `${i * -0.21}s`, animationPlayState: playing ? "running" : "paused" }} />)}
      </div>
      {title && <p className="max-w-full truncate text-2xl font-bold sm:text-3xl">{title}</p>}
      <p className="max-w-md text-sm text-stage-ink/70">The YouTube video can't play here. This silent preview keeps time so you can follow the lyrics.</p>
      {controls
        ? <div className="absolute inset-x-0 bottom-0 flex items-center gap-3 bg-stage-raised px-4 py-3">
            <button type="button" onClick={() => (playing ? previewPause() : previewPlay())} aria-label={playing ? "Pause" : "Play"}
              className="focus-ring grid size-10 shrink-0 place-items-center rounded-full bg-highlight text-ink">
              {playing ? <Pause className="size-5" /> : <Play className="size-5" />}
            </button>
            <input type="range" min={0} max={PREVIEW_SECONDS} step={1} value={Math.floor(seconds)} onChange={(e) => previewSeek(Number(e.target.value))}
              aria-label="Song position" className="min-w-0 flex-1 accent-highlight" />
            <span className="shrink-0 text-sm tabular-nums text-stage-ink/80">{formatTime(seconds)} / {formatTime(PREVIEW_SECONDS)}</span>
          </div>
        : <div className="absolute inset-x-0 bottom-0 h-1.5 bg-stage-ink/10"><div className="h-full bg-highlight" style={{ width: `${(seconds / PREVIEW_SECONDS) * 100}%` }} /></div>}
    </div>
  </div>;
});

/** Human-readable YouTube error (codes from the IFrame API docs). */
export function youtubeErrorMessage(code: number): string {
  if (code === 101 || code === 150) return "The owner of this video does not allow it to be embedded.";
  if (code === 100) return "This video was removed or is private.";
  if (code === -1) return "The YouTube player could not be loaded. Check your connection or content blockers.";
  return "This video cannot be played.";
}
