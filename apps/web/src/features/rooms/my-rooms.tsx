import { formatRelativeTime } from "@melodix/shared/format";
import type { RoomMember, RoomSummary } from "@melodix/shared/types";
import { ChevronRight, DoorClosed, Mic } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { useMyRooms } from "./use-room";

const COLLAPSED_COUNT = 5;

/** "Your rooms" on the Rooms page: rooms the person hosts or has joined, open ones first. */
export function MyRooms() {
  const rooms = useMyRooms();
  const [expanded, setExpanded] = useState(false);
  const list = rooms.data ?? [];

  if (list.length === 0) {
    if (!rooms.error) return null;
    return <p role="alert" className="mb-8 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-danger">
      Your rooms could not be loaded.
      <button type="button" onClick={() => void rooms.refetch()} className="focus-ring rounded-sm font-semibold underline-offset-2 hover:underline">Try again</button>
    </p>;
  }

  const visible = expanded ? list : list.slice(0, COLLAPSED_COUNT);
  return <section aria-labelledby="my-rooms-title" className="mb-8">
    <h2 id="my-rooms-title" className="mb-3 text-lg font-semibold">Your rooms</h2>
    <Card className="p-2">
      <ul className="space-y-1">{visible.map((summary) => <li key={summary.room.id}><RoomRow summary={summary} /></li>)}</ul>
      {list.length > COLLAPSED_COUNT && <Button variant="ghost" size="sm" className="mt-1 w-full" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>
        {expanded ? "Show fewer rooms" : `Show all ${list.length} rooms`}
      </Button>}
    </Card>
  </section>;
}

function RoomRow({ summary }: { summary: RoomSummary }) {
  const { room, me, memberCount, nowPlaying } = summary;
  const open = room.status === "open";
  return <Link to={`/room/${room.code}`} className="focus-ring group flex items-center gap-3 rounded-xl px-3 py-2.5 transition hover:bg-ink/4 sm:gap-4">
    <RoomTile open={open} playing={Boolean(nowPlaying)} />
    <div className="min-w-0 flex-1">
      <p className="flex items-center gap-2">
        <span className={cn("truncate font-semibold", !open && "text-ink-soft")}>{room.name}</span>
        <RoleBadge role={me.role} />
      </p>
      <p className="line-clamp-2 text-sm text-muted"><RoomStatus summary={summary} /></p>
    </div>
    <div className="hidden shrink-0 text-right sm:block">
      <p className="font-mono text-sm font-medium tracking-wider text-ink-soft">{room.code}</p>
      <p className="text-xs text-muted">{memberCount === 1 ? "1 singer" : `${memberCount} singers`}</p>
    </div>
    <ChevronRight aria-hidden className="size-4 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-ink" />
  </Link>;
}

/** Live rooms show a little level meter, like the TV screen; idle and closed rooms an icon. */
function RoomTile({ open, playing }: { open: boolean; playing: boolean }) {
  if (open && playing) {
    return <span aria-hidden className="flex size-10 shrink-0 items-end justify-center gap-0.5 rounded-xl bg-stage px-2.5 pt-3 pb-2.5">
      {[0, 1, 2].map((i) => <span key={i} className="eq-bar w-1.5 rounded-full bg-highlight" style={{ animationDelay: `${i * -0.3}s` }} />)}
    </span>;
  }
  return <span aria-hidden className={cn("grid size-10 shrink-0 place-items-center rounded-xl", open ? "bg-primary-soft text-primary" : "bg-ink/5 text-muted")}>
    {open ? <Mic className="size-5" /> : <DoorClosed className="size-5" />}
  </span>;
}

function RoleBadge({ role }: { role: RoomMember["role"] }) {
  return role === "host"
    ? <Badge className="shrink-0 border-primary/20 bg-primary-soft px-2 py-0.5 text-primary">Host</Badge>
    : <Badge className="shrink-0 px-2 py-0.5">Guest</Badge>;
}

const songs = (n: number) => (n === 1 ? "1 song" : `${n} songs`);

function RoomStatus({ summary: { room, queuedCount, nowPlaying } }: { summary: RoomSummary }) {
  if (room.status === "closed") return <>Closed {formatRelativeTime(room.closedAt ?? room.createdAt)}</>;
  if (nowPlaying) {
    return <>
      <span className="sr-only">Now playing: </span>
      <span className="font-medium text-ink-soft">{nowPlaying.song.title}</span>, sung by {nowPlaying.singerName}
      {queuedCount > 0 && `, then ${queuedCount === 1 ? "1 more song" : `${queuedCount} more songs`}`}
    </>;
  }
  return <>{queuedCount > 0 ? `${songs(queuedCount)} in the queue` : "Nothing queued yet"}</>;
}
