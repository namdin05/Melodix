import { useMutation, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@melodix/shared/api-client";
import { scoreLabel, type VoiceScore } from "@melodix/shared/voice";
import { LoaderCircle, Save, Trophy } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { savePerformance } from "./score";
import type { VoiceSession } from "./use-voice-analyzer";

interface Props {
  open: boolean;
  onOpenChange(open: boolean): void;
  songId: string;
  roomId?: string | null;
  score: VoiceScore | null;
  session: VoiceSession | null;
  hasLyrics: boolean;
}

export function ScoreDialog({ open, onOpenChange, songId, roomId, score, session, hasLyrics }: Props) {
  const client = useQueryClient();
  const [keep, setKeep] = useState(true);
  const audioUrl = useMemo(() => (session?.recording ? URL.createObjectURL(session.recording) : null), [session]);
  useEffect(() => () => { if (audioUrl) URL.revokeObjectURL(audioUrl); }, [audioUrl]);

  const save = useMutation({
    mutationFn: () => savePerformance({ songId, roomId: roomId ?? null, score: score!, session: session!, keepRecording: keep }),
    onSuccess: async () => {
      toast.success("Performance saved");
      await Promise.all([
        client.invalidateQueries({ queryKey: queryKeys.performancesAll }),
        client.invalidateQueries({ queryKey: queryKeys.libraryAll })
      ]);
      onOpenChange(false);
    },
    onError: (e) => toast.error(e.message)
  });

  if (!score) return null;
  const parts = hasLyrics
    ? [["On the lyrics", score.breakdown.coverage], ["Timing", score.breakdown.timing], ["Steady notes", score.breakdown.stability]] as const
    : [["Steady notes", score.breakdown.stability], ["Time singing", Math.min(1, score.breakdown.voicedRatio / 0.4)]] as const;

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2"><Trophy className="size-5 text-amber-300" />{scoreLabel(score.score)}</DialogTitle>
        <DialogDescription>A fun score based on your voice only: singing on the lyric lines, coming in on time and holding notes steadily. It does not compare you with the original melody.</DialogDescription>
      </DialogHeader>
      <p className="py-2 text-center text-7xl font-black tabular-nums tracking-tight text-transparent bg-gradient-to-r from-blue-400 to-fuchsia-400 bg-clip-text">{score.score}</p>
      <div className="space-y-3">
        {parts.map(([label, value]) => <div key={label}>
          <div className="mb-1 flex justify-between text-sm"><span className="text-muted">{label}</span><span className="tabular-nums">{Math.round(value * 100)}%</span></div>
          <div className="h-2 rounded-full bg-white/10"><div className="h-full rounded-full bg-primary" style={{ width: `${value * 100}%` }} /></div>
        </div>)}
      </div>
      {audioUrl && <div className="mt-4 space-y-2">
        <audio controls src={audioUrl} className="w-full" />
        <label className="flex items-center gap-2 text-sm text-muted"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />Keep the recording (private to you)</label>
      </div>}
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="outline" onClick={() => onOpenChange(false)}>Discard</Button>
        <Button onClick={() => save.mutate()} disabled={save.isPending || !session}>{save.isPending ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />}Save</Button>
      </div>
    </DialogContent>
  </Dialog>;
}
