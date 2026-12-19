import { useCallback, useEffect, useRef, useState } from "react";
import { detectPitch, frequencyToMidi, rms, type VoiceFrame } from "@melodix/shared/voice";

const FRAME_SIZE = 2048;
const SAMPLE_INTERVAL_MS = 40;
const PREFERRED_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];

export type MicState = "idle" | "requesting" | "live" | "denied" | "unsupported";

export interface VoiceSession {
  frames: VoiceFrame[];
  recording: Blob | null;
  mimeType: string | null;
  durationMs: number;
}

/**
 * Captures the microphone, detects pitch every 40 ms and optionally records audio.
 * `getSongTimeMs` maps each frame to the song position so scoring can align with lyrics.
 * Echo cancellation stays on to reduce speaker bleed; headphones work best.
 */
export function useVoiceAnalyzer(getSongTimeMs: () => number) {
  const [state, setState] = useState<MicState>(() =>
    typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function" ? "idle" : "unsupported");
  const [level, setLevel] = useState(0);
  const [midi, setMidi] = useState<number | null>(null);

  const timeRef = useRef(getSongTimeMs);
  timeRef.current = getSongTimeMs;
  const session = useRef<{
    stream: MediaStream; context: AudioContext; interval: number; frames: VoiceFrame[];
    recorder: MediaRecorder | null; chunks: Blob[]; startedAt: number; mimeType: string | null;
  } | null>(null);

  const stopTracks = () => {
    const s = session.current;
    if (!s) return;
    window.clearInterval(s.interval);
    s.stream.getTracks().forEach((t) => t.stop());
    void s.context.close();
  };

  const start = useCallback(async (options: { record: boolean }) => {
    if (session.current) return true;
    setState("requesting");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false, channelCount: 1 }
      });
    } catch {
      setState("denied");
      return false;
    }
    const context = new AudioContext();
    const source = context.createMediaStreamSource(stream);
    const analyser = context.createAnalyser();
    analyser.fftSize = FRAME_SIZE;
    source.connect(analyser);
    const buffer = new Float32Array(FRAME_SIZE);
    const frames: VoiceFrame[] = [];

    let recorder: MediaRecorder | null = null;
    const chunks: Blob[] = [];
    let mimeType: string | null = null;
    if (options.record && typeof MediaRecorder !== "undefined") {
      mimeType = PREFERRED_TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? null;
      recorder = new MediaRecorder(stream, mimeType ? { mimeType, audioBitsPerSecond: 96_000 } : undefined);
      recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      recorder.start(1000);
      mimeType = recorder.mimeType || mimeType;
    }

    const interval = window.setInterval(() => {
      analyser.getFloatTimeDomainData(buffer);
      const loudness = rms(buffer);
      const { frequency } = detectPitch(buffer, context.sampleRate);
      frames.push({ timeMs: timeRef.current(), rms: loudness, frequency });
      setLevel(Math.min(1, loudness * 6));
      setMidi(frequency ? frequencyToMidi(frequency) : null);
    }, SAMPLE_INTERVAL_MS);

    session.current = { stream, context, interval, frames, recorder, chunks, startedAt: performance.now(), mimeType };
    setState("live");
    return true;
  }, []);

  const stop = useCallback(async (): Promise<VoiceSession | null> => {
    const s = session.current;
    if (!s) return null;
    session.current = null;
    let recording: Blob | null = null;
    if (s.recorder && s.recorder.state !== "inactive") {
      await new Promise<void>((resolve) => { s.recorder!.onstop = () => resolve(); s.recorder!.stop(); });
      recording = s.chunks.length ? new Blob(s.chunks, { type: s.mimeType ?? "audio/webm" }) : null;
    }
    window.clearInterval(s.interval);
    s.stream.getTracks().forEach((t) => t.stop());
    void s.context.close();
    setState("idle");
    setLevel(0);
    setMidi(null);
    return { frames: s.frames, recording, mimeType: s.mimeType?.split(";")[0] ?? null, durationMs: performance.now() - s.startedAt };
  }, []);

  useEffect(() => () => { stopTracks(); session.current = null; }, []);

  return { state, level, midi, start, stop };
}
