import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@melodix/shared/api-client";
import { parseLrc } from "@melodix/shared/lrc";
import type { RoomControlMessage } from "@melodix/shared/types";
import { YT_STATE } from "@melodix/shared/youtube";
import { ArrowLeft, Maximize, Music2, Play } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { LyricsView } from "@/features/karaoke/lyrics-view";
import { usePlaybackClock } from "@/features/karaoke/use-playback-clock";
import { YouTubePlayer, type YouTubePlayerHandle, youtubeErrorMessage } from "@/features/karaoke/youtube-player";
import { RoomQr } from "@/features/rooms/room-qr";
import { useRoomChannel, useRoomState } from "@/features/rooms/use-room";
import { ApiError, api } from "@/lib/api-client";

/** Full-screen TV view: plays the queue, shows lyrics, and reports time to phones. */
export function RoomScreenPage() {
  const { code = "" } = useParams();
  const roomCode = code.toUpperCase();
  const state = useRoomState(roomCode);
  const room = state.data?.room;
  const isHost = state.data?.me.role === "host";
  const playing = state.data?.queue.find((i) => i.status === "playing") ?? null;
  const upNext = state.data?.queue.filter((i) => i.status === "queued") ?? [];

  // Browsers require a click before playing audio, so the screen starts behind an overlay.
  const [started, setStarted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const player = useRef<YouTubePlayerHandle>(null);
  const { positionMs, playing: isPlaying } = usePlaybackClock(player, Boolean(playing));

  const detail = useQuery({
    queryKey: queryKeys.song(playing?.songId ?? "none"),
    queryFn: ({ signal }) => api.songs.detail(playing!.songId, signal),
    enabled: Boolean(playing?.song.hasSyncedLyrics)
  });
  const lyrics = useMemo(() => parseLrc(detail.data?.data.lyricsLrc), [detail.data]);
  const offsetMs = (detail.data?.data.lyricsOffsetMs ?? 0) + lyrics.offsetMs;

  const advancing = useRef(false);
  const advance = useCallback(async (skip = false) => {
    if (!room || !isHost || advancing.current) return;
    advancing.current = true;
    setError(null);
    try {
      await api.rooms.advance(room.id, { fromItemId: playing?.id ?? null, skip });
      await state.refetch();
    } finally {
      advancing.current = false;
    }
  }, [isHost, playing?.id, room, state]);

  const send = useRoomChannel(room?.id, roomCode, (message: RoomControlMessage) => {
    if (message.type === "play") player.current?.play();
    if (message.type === "pause") player.current?.pause();
    if (message.type === "skip") void advance(true);
    if (message.type === "seek") player.current?.seek(message.seconds);
  });

  // Start automatically when songs are waiting and nothing is playing.
  useEffect(() => {
    if (started && isHost && !playing && upNext.length > 0) void advance();
  }, [advance, isHost, playing, started, upNext.length]);

  // Report playback time to phones once a second (used for phone-side scoring).
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      const p = player.current;
      if (!p) return;
      send({ type: "time", itemId: playing.id, seconds: p.currentTime(), playing: p.state() === YT_STATE.PLAYING, sentAt: Date.now() });
    }, 1000);
    return () => window.clearInterval(id);
  }, [playing, send]);

  if (state.error instanceof ApiError && state.error.status === 404) return <Navigate to={`/join/${roomCode}`} replace />;
  if (!state.data || !room) return <div className="grid min-h-screen place-items-center bg-stage text-stage-ink/60">Loading room…</div>;

  return <div className="relative flex min-h-screen flex-col bg-stage text-stage-ink">
    {!started && <div className="absolute inset-0 z-20 grid place-items-center bg-stage/95">
      <div className="space-y-6 text-center">
        <h1 className="text-4xl font-bold">{room.name}</h1>
        <RoomQr code={room.code} size={220} />
        <div className="flex justify-center gap-3">
          <Button size="lg" onClick={() => setStarted(true)}><Play className="size-5" />Start the show</Button>
          <Button size="lg" variant="secondary" onClick={() => { setStarted(true); void document.documentElement.requestFullscreen?.()?.catch(() => undefined); }}><Maximize className="size-5" />Full screen</Button>
        </div>
        <Link to={`/room/${room.code}`} className="focus-ring inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm text-stage-ink/70 hover:text-stage-ink"><ArrowLeft className="size-4" />Back to room</Link>
        {!isHost && <p className="text-sm text-stage-ink/60">Only the host's screen moves the queue forward.</p>}
      </div>
    </div>}

    <div className="relative flex-1">
      {playing?.song.youtubeVideoId && started
        ? <YouTubePlayer
            ref={player}
            videoId={playing.song.youtubeVideoId}
            title={playing.song.title}
            autoplay
            controls={false}
            onStateChange={(s) => { if (s === YT_STATE.ENDED) void advance(); }}
            onError={(c) => { setError(`${youtubeErrorMessage(c)} Skipping…`); window.setTimeout(() => void advance(true), 4000); }}
            className="absolute inset-0 [&>div]:size-full [&_iframe]:size-full"
          />
        : <div className="absolute inset-0 grid place-items-center">
            <div className="text-center">
              <Music2 className="mx-auto mb-4 size-16 text-highlight" />
              <p className="text-3xl font-semibold">{upNext.length ? "Get ready…" : "Scan the code and add a song"}</p>
            </div>
          </div>}
      {error && <p className="absolute left-1/2 top-6 -translate-x-1/2 rounded-xl bg-danger px-4 py-2 text-white">{error}</p>}
    </div>

    {playing && lyrics.lines.length > 0 && <div className="bg-stage px-6 py-6">
      <LyricsView lines={lyrics.lines} positionMs={positionMs} offsetMs={offsetMs} size="xl" tone="stage" />
    </div>}

    <footer className="flex items-center gap-6 border-t border-stage-ink/10 bg-stage-raised px-6 py-3">
      <Link to={`/room/${room.code}`} aria-label="Back to room" className="focus-ring grid size-10 shrink-0 place-items-center rounded-full text-stage-ink/60 hover:bg-stage-ink/10 hover:text-stage-ink"><ArrowLeft className="size-5" /></Link>
      <RoomQr code={room.code} size={72} className="p-1.5 [&>span]:text-xs" />
      <div className="min-w-0 flex-1">
        {playing && <p className="truncate text-lg"><span className="text-stage-ink/60">Now:</span> {playing.song.title} — <span className="text-highlight">{playing.singerName}</span>{!isPlaying && started && <span className="ml-2 text-stage-ink/60">(paused)</span>}</p>}
        <p className="truncate text-stage-ink/60">{upNext.length ? <>Next: {upNext.slice(0, 3).map((i) => `${i.song.title} (${i.singerName})`).join(", ")}</> : "Queue is empty"}</p>
      </div>
      {isHost && playing && <Button variant="secondary" onClick={() => void advance(true)}>Skip</Button>}
    </footer>
  </div>;
}
