import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@melodix/shared/api-client";
import { parseLrc } from "@melodix/shared/lrc";
import type { VoiceScore } from "@melodix/shared/voice";
import { YT_STATE } from "@melodix/shared/youtube";
import { ArrowLeft, Headphones, Mic, MicOff, Minus, Plus, Square } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ErrorState } from "@/components/error-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { LyricsView } from "@/features/karaoke/lyrics-view";
import { useLocalLyricsOffset } from "@/features/karaoke/lyrics-offset";
import { PitchMeter } from "@/features/karaoke/pitch-meter";
import { scoreSession } from "@/features/karaoke/score";
import { ScoreDialog } from "@/features/karaoke/score-dialog";
import { usePlaybackClock } from "@/features/karaoke/use-playback-clock";
import { type VoiceSession, useVoiceAnalyzer } from "@/features/karaoke/use-voice-analyzer";
import { YouTubePlayer, type YouTubePlayerHandle, youtubeErrorMessage } from "@/features/karaoke/youtube-player";
import { api } from "@/lib/api-client";

export function SingPage() {
  const { id = "" } = useParams();
  const query = useQuery({ queryKey: queryKeys.song(id), queryFn: ({ signal }) => api.songs.detail(id, signal), enabled: Boolean(id) });
  const song = query.data?.data;
  const player = useRef<YouTubePlayerHandle>(null);
  const { positionMs } = usePlaybackClock(player, Boolean(song?.youtubeVideoId));
  const local = useLocalLyricsOffset(id);
  const lyrics = useMemo(() => parseLrc(song?.lyricsLrc), [song?.lyricsLrc]);
  const offsetMs = (song?.lyricsOffsetMs ?? 0) + lyrics.offsetMs + local.offset;
  const [showLyrics, setShowLyrics] = useState(true);
  const [scoring, setScoring] = useState(false);
  const [record, setRecord] = useState(true);
  const [result, setResult] = useState<{ score: VoiceScore; session: VoiceSession } | null>(null);
  const [playerError, setPlayerError] = useState<string | null>(null);

  const voice = useVoiceAnalyzer(() => (player.current?.currentTime() ?? 0) * 1000 + offsetMs);

  const finish = async () => {
    const session = await voice.stop();
    setScoring(false);
    if (session && session.frames.length > 25) setResult({ score: scoreSession(session, song?.lyricsLrc ?? null), session });
  };

  const toggleScoring = async () => {
    if (scoring) return finish();
    const ok = await voice.start({ record });
    if (!ok) return;
    setScoring(true);
    player.current?.seek(0);
    player.current?.play();
  };

  if (query.isLoading) return <Skeleton className="aspect-video w-full" />;
  if (query.isError || !song) return <ErrorState message="Unable to load this song." retry={() => void query.refetch()} />;
  if (!song.youtubeVideoId) {
    return <ErrorState message="This song has no karaoke video yet. An admin can add a YouTube link to it." />;
  }

  return <div className="mx-auto max-w-5xl">
    <Button asChild variant="ghost" className="mb-4"><Link to={`/songs/${song.id}`}><ArrowLeft className="size-4" />{song.title}</Link></Button>
    <div className="overflow-hidden rounded-3xl border border-border bg-black">
      <YouTubePlayer
        ref={player}
        videoId={song.youtubeVideoId}
        onStateChange={(state) => { if (state === YT_STATE.ENDED && scoring) void finish(); }}
        onError={(code) => setPlayerError(youtubeErrorMessage(code))}
        className="aspect-video w-full [&>div]:size-full [&_iframe]:size-full"
      />
      {showLyrics && lyrics.lines.length > 0 && <div className="border-t border-border bg-gradient-to-b from-[#0b0f16] to-black px-4 py-6">
        <LyricsView lines={lyrics.lines} positionMs={positionMs} offsetMs={offsetMs} />
      </div>}
    </div>
    {playerError && <p role="alert" className="mt-3 rounded-xl border border-red-500/20 bg-red-500/5 p-3 text-sm text-red-300">{playerError}</p>}

    <div className="mt-4 flex flex-wrap items-center gap-3">
      <Button onClick={() => void toggleScoring()} variant={scoring ? "danger" : "default"} disabled={voice.state === "requesting" || voice.state === "unsupported"}>
        {scoring ? <><Square className="size-4" />Finish & score</> : <><Mic className="size-4" />Sing & score</>}
      </Button>
      {!scoring && <label className="flex items-center gap-2 text-sm text-muted"><input type="checkbox" checked={record} onChange={(e) => setRecord(e.target.checked)} />Record my voice</label>}
      {scoring && <PitchMeter level={voice.level} midi={voice.midi} />}
      {lyrics.lines.length > 0 && <div className="ml-auto flex items-center gap-1 text-sm">
        <span className="mr-1 text-muted">Lyrics {local.offset > 0 ? "+" : ""}{(local.offset / 1000).toFixed(1)}s</span>
        <Button size="icon" variant="outline" aria-label="Show lyrics later" onClick={() => local.nudge(-250)}><Minus className="size-4" /></Button>
        <Button size="icon" variant="outline" aria-label="Show lyrics earlier" onClick={() => local.nudge(250)}><Plus className="size-4" /></Button>
        <Button size="sm" variant="ghost" onClick={() => setShowLyrics((v) => !v)}>{showLyrics ? "Hide" : "Show"}</Button>
      </div>}
    </div>
    {voice.state === "denied" && <p className="mt-3 flex items-center gap-2 text-sm text-amber-300"><MicOff className="size-4" />Microphone access was blocked. Allow it in your browser to get a score.</p>}
    {voice.state === "unsupported" && <p className="mt-3 text-sm text-muted">This browser cannot use the microphone, so scoring is unavailable.</p>}
    <p className="mt-3 flex items-center gap-2 text-xs text-muted"><Headphones className="size-4" />Use headphones while scoring so the music does not leak into your microphone.</p>
    {lyrics.lines.length === 0 && <p className="mt-2 text-xs text-muted">No synced lyrics for this song yet: sing along with the lyrics in the video.</p>}

    <ScoreDialog
      open={Boolean(result)}
      onOpenChange={(open) => { if (!open) setResult(null); }}
      songId={song.id}
      score={result?.score ?? null}
      session={result?.session ?? null}
      hasLyrics={lyrics.lines.length > 0}
    />
  </div>;
}
