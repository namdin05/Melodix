import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PageMeta } from "../types/songs.js";
import type { PerformanceCreateInput, PerformanceDto } from "../types/karaoke.js";
import { AppError } from "../utils/app-error.js";
import { throwDatabaseError } from "../utils/supabase-error.js";

const BUCKET = "recordings";
const COLUMNS = "id,song_id,room_id,score,score_breakdown,duration_ms,recording_path,created_at,songs(id,title,artist)";
const EXTENSIONS: Record<string, string> = {
  "audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "m4a", "audio/m4a": "m4a", "audio/x-m4a": "m4a",
  "audio/aac": "aac", "audio/mpeg": "mp3", "audio/wav": "wav"
};

type Row = Record<string, unknown>;

export function mapPerformance(row: Row): PerformanceDto {
  const song = (Array.isArray(row.songs) ? row.songs[0] : row.songs) as Row | null | undefined;
  const breakdown = (row.score_breakdown ?? {}) as Record<string, unknown>;
  return {
    id: String(row.id),
    songId: String(row.song_id),
    roomId: row.room_id ? String(row.room_id) : null,
    score: Number(row.score),
    scoreBreakdown: {
      coverage: Number(breakdown.coverage ?? 0),
      stability: Number(breakdown.stability ?? 0),
      timing: Number(breakdown.timing ?? 0),
      voicedRatio: Number(breakdown.voicedRatio ?? 0)
    },
    durationMs: Number(row.duration_ms),
    recordingPath: row.recording_path ? String(row.recording_path) : null,
    createdAt: String(row.created_at),
    song: { id: String(song?.id ?? row.song_id), title: String(song?.title ?? ""), artist: String(song?.artist ?? "") }
  };
}

export class PerformanceRepository {
  constructor(private readonly db: SupabaseClient, private readonly userId: string) {}

  async create(input: PerformanceCreateInput): Promise<PerformanceDto> {
    const id = randomUUID();
    const ext = EXTENSIONS[input.recordingMimeType ?? "audio/webm"] ?? "webm";
    const result = await this.db
      .from("performances")
      .insert({
        id,
        user_id: this.userId,
        song_id: input.songId,
        room_id: input.roomId ?? null,
        score: input.score,
        score_breakdown: input.scoreBreakdown,
        duration_ms: input.durationMs,
        recording_path: input.withRecording ? `${this.userId}/${id}.${ext}` : null
      })
      .select(COLUMNS)
      .single();
    if (result.error?.code === "23503") throw new AppError(404, "SONG_NOT_FOUND", "Song not found");
    throwDatabaseError(result.error, "Unable to save performance");
    return mapPerformance(result.data as Row);
  }

  async signedUpload(path: string): Promise<{ path: string; signedUrl: string; token: string }> {
    const result = await this.db.storage.from(BUCKET).createSignedUploadUrl(path);
    if (result.error || !result.data) throw new AppError(500, "STORAGE_ERROR", "Unable to prepare the recording upload");
    return { path: result.data.path, signedUrl: result.data.signedUrl, token: result.data.token };
  }

  async list(page: number, limit: number): Promise<{ data: PerformanceDto[]; meta: PageMeta }> {
    const from = (page - 1) * limit;
    const result = await this.db
      .from("performances")
      .select(COLUMNS, { count: "exact" })
      .eq("user_id", this.userId)
      .order("created_at", { ascending: false })
      .range(from, from + limit - 1);
    throwDatabaseError(result.error, "Unable to load performances");
    const total = result.count ?? 0;
    return {
      data: ((result.data ?? []) as Row[]).map(mapPerformance),
      meta: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) }
    };
  }

  async find(id: string): Promise<PerformanceDto | null> {
    const result = await this.db.from("performances").select(COLUMNS).eq("id", id).eq("user_id", this.userId).maybeSingle();
    throwDatabaseError(result.error, "Unable to load performance");
    return result.data ? mapPerformance(result.data as Row) : null;
  }

  async signedDownload(path: string, expiresIn: number): Promise<string | null> {
    const result = await this.db.storage.from(BUCKET).createSignedUrl(path, expiresIn);
    return result.error || !result.data ? null : result.data.signedUrl;
  }

  async delete(performance: PerformanceDto): Promise<void> {
    if (performance.recordingPath) await this.db.storage.from(BUCKET).remove([performance.recordingPath]);
    const result = await this.db.from("performances").delete().eq("id", performance.id).eq("user_id", this.userId);
    throwDatabaseError(result.error, "Unable to delete performance");
  }
}
