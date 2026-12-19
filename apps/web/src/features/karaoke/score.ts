import { parseLrc, singableLines } from "@melodix/shared/lrc";
import type { PerformanceCreated } from "@melodix/shared/types";
import { scorePerformance, type VoiceScore } from "@melodix/shared/voice";
import { api } from "@/lib/api-client";
import { supabase } from "@/lib/supabase";
import type { VoiceSession } from "./use-voice-analyzer";

export function scoreSession(session: VoiceSession, lyricsLrc: string | null): VoiceScore {
  const { lines } = parseLrc(lyricsLrc);
  return scorePerformance(session.frames, singableLines(lines));
}

/** Saves the score and, when present, uploads the recording to the private bucket. */
export async function savePerformance(input: {
  songId: string;
  roomId?: string | null;
  score: VoiceScore;
  session: VoiceSession;
  keepRecording: boolean;
}): Promise<PerformanceCreated> {
  const withRecording = input.keepRecording && Boolean(input.session.recording);
  const result = await api.performances.create({
    songId: input.songId,
    roomId: input.roomId ?? null,
    score: input.score.score,
    scoreBreakdown: input.score.breakdown,
    durationMs: Math.round(input.session.durationMs),
    withRecording,
    ...(withRecording && input.session.mimeType ? { recordingMimeType: input.session.mimeType } : {})
  });
  const upload = result.data.upload;
  if (upload && input.session.recording) {
    const { error } = await supabase.storage.from("recordings").uploadToSignedUrl(upload.path, upload.token, input.session.recording, {
      contentType: input.session.mimeType ?? "audio/webm"
    });
    if (error) throw new Error("Score saved, but the recording upload failed");
  }
  return result.data;
}
