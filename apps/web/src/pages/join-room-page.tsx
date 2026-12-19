import { useMutation } from "@tanstack/react-query";
import { LoaderCircle, Music2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "@/app/auth-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api-client";

/** Landing page for the QR code: guests join with just a name (anonymous session). */
export function JoinRoomPage() {
  const { code = "" } = useParams();
  const roomCode = code.toUpperCase();
  const navigate = useNavigate();
  const { user, profile, signInAsGuest } = useAuth();
  const [name, setName] = useState(profile?.displayName ?? "");

  const join = useMutation({
    mutationFn: async () => {
      if (!user) await signInAsGuest(name.trim());
      return api.rooms.join({ code: roomCode, displayName: name.trim() });
    },
    onSuccess: () => navigate(`/room/${roomCode}`, { replace: true })
  });
  const submit = (e: FormEvent) => { e.preventDefault(); join.mutate(); };

  return <div className="grid min-h-screen place-items-center p-4">
    <Card className="w-full max-w-sm"><CardContent className="space-y-5 pt-6">
      <div className="flex items-center gap-3"><span className="grid size-11 place-items-center rounded-xl bg-primary"><Music2 className="size-5" /></span><div><p className="text-xs uppercase tracking-[0.2em] text-muted">Melodix room</p><p className="font-mono text-2xl font-bold tracking-[0.3em]">{roomCode}</p></div></div>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2"><Label htmlFor="guest-name">Your name</Label><Input id="guest-name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Shown next to your songs" autoFocus required /></div>
        {join.error && <p role="alert" className="text-sm text-red-300">{join.error.message}</p>}
        <Button className="w-full" disabled={join.isPending || !name.trim()}>{join.isPending && <LoaderCircle className="size-4 animate-spin" />}Join and pick songs</Button>
      </form>
      {!user && <p className="text-center text-xs text-muted">No account needed. <Link to="/login" state={{ from: `/join/${roomCode}` }} className="text-blue-300 underline">Sign in</Link> to keep your library and recordings.</p>}
    </CardContent></Card>
  </div>;
}
