// API-side karaoke contracts. Structurally identical to packages/shared/src/types.ts
// (verified at compile time in tests/contracts.test.ts).

export interface RoomDto {
  id: string;
  code: string;
  name: string;
  hostId: string;
  status: "open" | "closed";
  nowPlayingItemId: string | null;
  createdAt: string;
  closedAt: string | null;
}

export interface RoomMemberDto {
  roomId: string;
  userId: string;
  displayName: string;
  role: "host" | "guest";
  joinedAt: string;
}

export interface QueueItemDto {
  id: string;
  roomId: string;
  songId: string;
  requestedBy: string;
  singerName: string;
  position: number;
  status: "queued" | "playing" | "done" | "skipped";
  createdAt: string;
  song: { id: string; title: string; artist: string; youtubeVideoId: string | null; hasSyncedLyrics: boolean };
}

export interface RoomStateDto {
  room: RoomDto;
  me: RoomMemberDto;
  members: RoomMemberDto[];
  queue: QueueItemDto[];
}

/** A room the caller has joined, as host or guest, for the "Your rooms" list. */
export interface RoomSummaryDto {
  room: RoomDto;
  me: RoomMemberDto;
  memberCount: number;
  /** Songs waiting after the one playing. Closed rooms have none. */
  queuedCount: number;
  nowPlaying: QueueItemDto | null;
}

export interface ScoreBreakdownDto {
  coverage: number;
  stability: number;
  timing: number;
  voicedRatio: number;
}

export interface PerformanceDto {
  id: string;
  songId: string;
  roomId: string | null;
  score: number;
  scoreBreakdown: ScoreBreakdownDto;
  durationMs: number;
  recordingPath: string | null;
  createdAt: string;
  song: { id: string; title: string; artist: string };
}

export interface PerformanceCreateInput {
  songId: string;
  roomId?: string | null | undefined;
  score: number;
  scoreBreakdown: ScoreBreakdownDto;
  durationMs: number;
  withRecording: boolean;
  recordingMimeType?: string | undefined;
}

export interface LyricsLookupDto {
  id: number;
  trackName: string;
  artistName: string;
  durationSeconds: number | null;
  syncedLyrics: string | null;
  plainLyrics: string | null;
}
