import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@melodix/shared/api-client";
import { parseLrc } from "@melodix/shared/lrc";
import type { QueueItem, RoomControlMessage, Song } from "@melodix/shared/types";
import type { VoiceScore } from "@melodix/shared/voice";
import {
  ArrowDown, ArrowUp, Copy, LoaderCircle, Mic, MonitorPlay, Pause, Play, Power, QrCode, SkipForward, Square, Trash2
} from "lucide-react";
import { useRef, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { ErrorState } from "@/components/error-state";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { PitchMeter } from "@/features/karaoke/pitch-meter";
import { scoreSession } from "@/features/karaoke/score";
import { ScoreDialog } from "@/features/karaoke/score-dialog";
import { type VoiceSession, useVoiceAnalyzer } from "@/features/karaoke/use-voice-analyzer";
import { RoomQr } from "@/features/rooms/room-qr";
import { SongPicker } from "@/features/rooms/song-picker";
import { joinUrl, useRoomChannel, useRoomState } from "@/features/rooms/use-room";
import { ApiError, api } from "@/lib/api-client";
import { hashRouting } from "@/lib/config";
import { cn } from "@/lib/utils";

export function RoomPage() {
  const { code = "" } = useParams();
  const roomCode = code.toUpperCase();
  const state = useRoomState(roomCode);
  const room = state.data?.room;
  const isHost = state.data?.me.role === "host";

  // Latest playback time reported by the screen, used to align phone scoring with the song.
  const clock = useRef<{ itemId: string; ms: number; at: number; playing: boolean } | null>(null);
  const [screenPlaying, setScreenPlaying] = useState<boolean | null>(null);
  const send = useRoomChannel(room?.id, roomCode, (message: RoomControlMessage) => {
    if (message.type === "time") {
      clock.current = { itemId: message.itemId, ms: message.seconds * 1000, at: performance.now(), playing: message.playing };
      setScreenPlaying(message.playing);
    }
  });

  const [qrOpen, setQrOpen] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const run = async (key: string, fn: () => Promise<unknown>, success?: string) => {
    setPending(key);
    try {
      await fn();
      if (success) toast.success(success);
      await state.refetch();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setPending(null);
    }
  };

  if (state.isLoading) return <Skeleton className="h-96 w-full" />;
  if (state.error instanceof ApiError && state.error.status === 404) return <Navigate to={`/join/${roomCode}`} replace />;
  if (state.isError || !state.data || !room) return <ErrorState message="Unable to load this room." retry={() => void state.refetch()} />;

  const { queue, members, me } = state.data;
  const playing = queue.find((i) => i.status === "playing") ?? null;
  const upNext = queue.filter((i) => i.status === "queued");
  const closed = room.status === "closed";

  const enqueue = (song: Song) => run(`add:${song.id}`, () => api.rooms.enqueue(room.id, { songId: song.id }), `${song.title} added`);

  return <div className="mx-auto max-w-5xl space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <p className="text-xs font-semibold text-primary">{members.length} {members.length === 1 ? "singer" : "singers"} in the room</p>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{room.name}</h1>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => setQrOpen(true)}><QrCode className="size-4" /><span className="font-mono tracking-widest">{room.code}</span></Button>
        <Button variant="outline" onClick={() => void copyInvite(room.code)}><Copy className="size-4" />Invite</Button>
        {isHost && <Button asChild><Link to={`/room/${room.code}/screen`} target={hashRouting ? undefined : "_blank"}><MonitorPlay className="size-4" />Open TV screen</Link></Button>}
      </div>
    </div>
    {closed && <p className="rounded-xl border border-warning/30 bg-warning-soft p-3 text-sm text-warning">This room is closed.</p>}

    <Card><CardContent className="space-y-4 pt-6">
      <p className="text-xs text-muted">Now singing</p>
      {playing ? <div>
        <p className="text-xl font-semibold">{playing.song.title}</p>
        <p className="text-muted">{playing.song.artist} · <span className="text-primary">{playing.singerName}</span></p>
      </div> : <p className="text-muted">{upNext.length ? (isHost ? "Press Start on the TV screen or here." : "Waiting for the host to start.") : "The queue is empty. Add a song below."}</p>}

      {isHost && !closed && <div className="flex flex-wrap gap-2">
        {!playing && <Button disabled={!upNext.length || pending === "advance"} onClick={() => void run("advance", () => api.rooms.advance(room.id, { fromItemId: null }))}><Play className="size-4" />Start</Button>}
        {playing && <>
          <Button variant="secondary" onClick={() => send(screenPlaying === false ? { type: "play" } : { type: "pause" })}>{screenPlaying === false ? <Play className="size-4" /> : <Pause className="size-4" />}{screenPlaying === false ? "Play" : "Pause"}</Button>
          <Button variant="secondary" disabled={pending === "skip"} onClick={() => void run("skip", () => api.rooms.advance(room.id, { fromItemId: playing.id, skip: true }))}><SkipForward className="size-4" />Next song</Button>
        </>}
      </div>}

      {playing && <PhoneScoring key={playing.id} item={playing} roomId={room.id} isMine={playing.requestedBy === me.userId} clock={clock} />}
    </CardContent></Card>

    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <Card className="min-w-0"><CardContent className="pt-6">
        <h2 className="mb-3 font-semibold">Up next <span className="text-muted">({upNext.length})</span></h2>
        {upNext.length === 0 && <p className="text-sm text-muted">Nothing queued yet.</p>}
        <ol className="space-y-2">
          {upNext.map((item, index) => <QueueRow key={item.id} item={item} index={index} total={upNext.length}
            mine={item.requestedBy === me.userId} isHost={isHost} busy={pending?.endsWith(item.id) ?? false}
            onMove={(to) => void run(`move:${item.id}`, () => api.rooms.move(room.id, item.id, to))}
            onRemove={() => void run(`remove:${item.id}`, () => api.rooms.remove(room.id, item.id), "Removed from queue")} />)}
        </ol>
      </CardContent></Card>
      {!closed && <Card className="min-w-0"><CardContent className="pt-6">
        <h2 className="mb-3 font-semibold">Add a song</h2>
        <SongPicker onPick={(song) => void enqueue(song)} pendingId={pending?.startsWith("add:") ? pending.slice(4) : null} />
      </CardContent></Card>}
    </div>

    {isHost && !closed && <div className="flex justify-end">
      <Button variant="ghost" className="text-danger" disabled={pending === "close"} onClick={() => setConfirmClose(true)}><Power className="size-4" />Close room</Button>
    </div>}

    <AlertDialog open={confirmClose} onOpenChange={setConfirmClose}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Close this room for everyone?</AlertDialogTitle>
          <AlertDialogDescription>Guests can no longer join or add songs. The queue stays as it is.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it open</AlertDialogCancel>
          <AlertDialogAction onClick={() => void run("close", () => api.rooms.close(room.id), "Room closed")}>Close room</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    <Dialog open={qrOpen} onOpenChange={setQrOpen}>
      <DialogContent className="max-w-xs text-center">
        <DialogHeader><DialogTitle>Scan to join</DialogTitle></DialogHeader>
        <div className="flex justify-center"><RoomQr code={room.code} size={220} /></div>
      </DialogContent>
    </Dialog>
  </div>;
}

/** Copies the join link; where the clipboard is refused, shows the link to copy by hand. */
async function copyInvite(code: string) {
  const url = joinUrl(code);
  try {
    await navigator.clipboard.writeText(url);
    toast.success("Invite link copied");
  } catch {
    toast("Copy this invite link", { description: url });
  }
}

function QueueRow({ item, index, total, mine, isHost, busy, onMove, onRemove }: {
  item: QueueItem; index: number; total: number; mine: boolean; isHost: boolean; busy: boolean;
  onMove(position: number): void; onRemove(): void;
}) {
  return <li className={cn("flex items-center gap-1.5 rounded-xl border border-border bg-surface-raised/60 px-3 py-2", mine && "border-primary/30")}>
    <span className="mr-1.5 w-5 shrink-0 text-center text-sm tabular-nums text-muted">{index + 1}</span>
    <div className="min-w-0 flex-1">
      <p className="truncate font-medium">{item.song.title}</p>
      <p className="truncate text-xs text-muted">{item.song.artist} · {item.singerName}{mine && <Badge className="ml-2 py-0 text-[10px]">you</Badge>}</p>
    </div>
    {busy && <LoaderCircle className="size-4 animate-spin text-primary" />}
    {isHost && <>
      <Button size="icon" variant="ghost" className="size-8 min-h-8" aria-label="Move up" disabled={index === 0 || busy} onClick={() => onMove(index)}><ArrowUp className="size-4" /></Button>
      <Button size="icon" variant="ghost" className="size-8 min-h-8" aria-label="Move down" disabled={index === total - 1 || busy} onClick={() => onMove(index + 2)}><ArrowDown className="size-4" /></Button>
    </>}
    {(isHost || mine) && <Button size="icon" variant="ghost" className="size-8 min-h-8" aria-label="Remove" disabled={busy} onClick={onRemove}><Trash2 className="size-4" /></Button>}
  </li>;
}

/** Lets the current singer score themselves on their phone while the TV plays the video. */
function PhoneScoring({ item, roomId, isMine, clock }: {
  item: QueueItem; roomId: string; isMine: boolean;
  clock: React.RefObject<{ itemId: string; ms: number; at: number; playing: boolean } | null>;
}) {
  const [active, setActive] = useState(false);
  const [result, setResult] = useState<{ score: VoiceScore; session: VoiceSession } | null>(null);
  const detail = useQuery({
    queryKey: queryKeys.song(item.songId),
    queryFn: ({ signal }) => api.songs.detail(item.songId, signal),
    enabled: isMine && item.song.hasSyncedLyrics
  });
  const lyricsLrc = detail.data?.data.lyricsLrc ?? null;
  const offsetMs = (detail.data?.data.lyricsOffsetMs ?? 0) + parseLrc(lyricsLrc).offsetMs;

  const voice = useVoiceAnalyzer(() => {
    const c = clock.current;
    if (!c || c.itemId !== item.id) return 0;
    return c.ms + (c.playing ? performance.now() - c.at : 0) + offsetMs;
  });

  const stop = async () => {
    const session = await voice.stop();
    setActive(false);
    if (session && session.frames.length > 25) setResult({ score: scoreSession(session, lyricsLrc), session });
  };

  if (!isMine) return null;
  return <div className="rounded-2xl border border-primary/30 bg-primary-soft p-3">
    <div className="flex flex-wrap items-center gap-3">
      {!active
        ? <Button size="sm" onClick={() => void voice.start({ record: true }).then((ok) => setActive(ok))}><Mic className="size-4" />Score me on this phone</Button>
        : <Button size="sm" variant="danger" onClick={() => void stop()}><Square className="size-4" />Finish & score</Button>}
      {active && <PitchMeter level={voice.level} midi={voice.midi} />}
    </div>
    {voice.state === "denied" && <p className="mt-2 text-xs text-warning">Microphone access was blocked.</p>}
    {!active && <p className="mt-2 text-xs text-muted">Hold the phone near you; it listens to your voice and syncs with the TV.</p>}
    <ScoreDialog open={Boolean(result)} onOpenChange={(o) => { if (!o) setResult(null); }} songId={item.songId} roomId={roomId}
      score={result?.score ?? null} session={result?.session ?? null} hasLyrics={Boolean(lyricsLrc)} />
  </div>;
}
