import { useMutation } from "@tanstack/react-query";
import { DEMO_ROOM_CODE } from "@melodix/shared/mock";
import { DoorOpen, LoaderCircle, PartyPopper } from "lucide-react";
import { type FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/app/auth-provider";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MyRooms } from "@/features/rooms/my-rooms";
import { useMyRooms } from "@/features/rooms/use-room";
import { api } from "@/lib/api-client";
import { isMock } from "@/lib/config";

export function RoomsPage() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const defaultName = profile?.displayName ?? profile?.email?.split("@")[0] ?? "";
  const [roomName, setRoomName] = useState("Karaoke night");
  const [displayName, setDisplayName] = useState(defaultName);
  const [code, setCode] = useState("");
  const myRooms = useMyRooms();
  // The demo hint is for people who are not in the demo room yet; members find it in their list.
  const showDemoHint = isMock && myRooms.isSuccess && !myRooms.data.some((r) => r.room.code === DEMO_ROOM_CODE);

  const create = useMutation({
    mutationFn: () => api.rooms.create({ name: roomName.trim(), displayName: displayName.trim() }),
    onSuccess: (r) => navigate(`/room/${r.data.room.code}`)
  });
  const join = useMutation({
    mutationFn: () => api.rooms.join({ code: code.trim().toUpperCase(), displayName: displayName.trim() }),
    onSuccess: (r) => navigate(`/room/${r.data.room.code}`)
  });

  const submitCreate = (e: FormEvent) => { e.preventDefault(); create.mutate(); };
  const submitJoin = (e: FormEvent) => { e.preventDefault(); join.mutate(); };

  return <>
    <PageHeader eyebrow="Sing together" title="Karaoke rooms" description="Open a room on the TV or laptop, let friends scan the QR code and queue songs from their phones." />
    <MyRooms />
    <div className="mb-6 max-w-sm space-y-2"><Label htmlFor="display-name">Your name in rooms</Label><Input id="display-name" value={displayName} maxLength={40} onChange={(e) => setDisplayName(e.target.value)} /></div>
    <div className="grid gap-5 lg:grid-cols-2">
      <Card><CardContent className="space-y-4 pt-6">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><PartyPopper className="size-5 text-primary" />Host a room</h2>
        <form onSubmit={submitCreate} className="space-y-3">
          <div className="space-y-2"><Label htmlFor="room-name">Room name</Label><Input id="room-name" value={roomName} maxLength={80} onChange={(e) => setRoomName(e.target.value)} required /></div>
          {create.error && <p role="alert" className="text-sm text-danger">{create.error.message}</p>}
          <Button disabled={create.isPending || !displayName.trim() || !roomName.trim()}>{create.isPending && <LoaderCircle className="size-4 animate-spin" />}Create room</Button>
        </form>
      </CardContent></Card>
      <Card><CardContent className="space-y-4 pt-6">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><DoorOpen className="size-5 text-primary" />Join with a code</h2>
        <form onSubmit={submitJoin} className="space-y-3">
          <div className="space-y-2"><Label htmlFor="room-code">Room code</Label><Input id="room-code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={6} placeholder="ABC234" className="font-mono" required /></div>
          {showDemoHint && <p className="text-sm text-muted">Lan's birthday room is open in the demo. <button type="button" onClick={() => setCode(DEMO_ROOM_CODE)} className="focus-ring rounded-sm font-semibold text-primary hover:underline">Use code {DEMO_ROOM_CODE}</button></p>}
          {join.error && <p role="alert" className="text-sm text-danger">{join.error.message}</p>}
          <Button variant="secondary" disabled={join.isPending || code.trim().length !== 6 || !displayName.trim()}>{join.isPending && <LoaderCircle className="size-4 animate-spin" />}Join room</Button>
        </form>
      </CardContent></Card>
    </div>
  </>;
}
