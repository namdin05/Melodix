// Contracts shared by the Melodix API, web and mobile clients.
// Keep this file free of imports so every runtime (Node, Vite, Metro) can load it.

export interface ApiEnvelope<T> { data: T; }
export interface PageMeta { page: number; limit: number; total: number; totalPages: number; }
export interface PageResponse<T> { data: T[]; meta: PageMeta; }
export interface ApiErrorBody { error: { code: string; message: string; details?: unknown } }

export type Role = "user" | "admin";

export interface Profile {
  id: string;
  email: string | null;
  displayName: string | null;
  role: Role;
  isAnonymous?: boolean;
}

export interface Tag { id: string; name: string; }

export interface Song {
  id: string;
  title: string;
  artist: string;
  genre: string | null;
  language: string | null;
  defaultKey: string | null;
  difficulty: string | null;
  youtubeUrl: string | null;
  /** Derived by the database from youtubeUrl; null when the song cannot be played. */
  youtubeVideoId: string | null;
  hasSyncedLyrics: boolean;
  createdAt: string;
  updatedAt: string;
  tags: Tag[];
  inLibrary?: boolean;
}

/** Full karaoke payload returned by GET /songs/:id. */
export interface SongDetail extends Song {
  lyricsLrc: string | null;
  lyricsOffsetMs: number;
}

export interface LibrarySong extends Song {
  userSongId: string;
  favorite: boolean;
  preferredKey: string | null;
  personalNote: string | null;
  timesSung: number;
  lastSungAt: string | null;
  addedAt: string;
}

export interface SearchFilters {
  q?: string;
  genre?: string;
  language?: string;
  difficulty?: string;
  tags?: string[];
  key?: string;
  favorite?: boolean;
  /** Only songs that have an embeddable YouTube video. */
  playable?: boolean;
  sort?: string;
  page?: number;
  limit?: number;
}

export interface SongWrite {
  title: string;
  artist: string;
  genre: string | null;
  language: string | null;
  defaultKey: string | null;
  difficulty: string | null;
  youtubeUrl: string | null;
  lyricsLrc: string | null;
  lyricsOffsetMs: number;
  tagIds: string[];
}

export interface LibraryPersonalUpdate {
  favorite?: boolean;
  preferredKey?: string | null;
  personalNote?: string | null;
}

// ---------------------------------------------------------------------------
// Karaoke rooms
// ---------------------------------------------------------------------------

export type RoomStatus = "open" | "closed";
export type RoomRole = "host" | "guest";
export type QueueStatus = "queued" | "playing" | "done" | "skipped";

export interface Room {
  id: string;
  code: string;
  name: string;
  hostId: string;
  status: RoomStatus;
  nowPlayingItemId: string | null;
  createdAt: string;
  closedAt: string | null;
}

export interface RoomMember {
  roomId: string;
  userId: string;
  displayName: string;
  role: RoomRole;
  joinedAt: string;
}

export interface QueueSong {
  id: string;
  title: string;
  artist: string;
  youtubeVideoId: string | null;
  hasSyncedLyrics: boolean;
}

export interface QueueItem {
  id: string;
  roomId: string;
  songId: string;
  requestedBy: string;
  singerName: string;
  position: number;
  status: QueueStatus;
  createdAt: string;
  song: QueueSong;
}

export interface RoomState {
  room: Room;
  me: RoomMember;
  members: RoomMember[];
  queue: QueueItem[];
}

/** A room the signed-in person has joined, as host or guest, for the "Your rooms" list. */
export interface RoomSummary {
  room: Room;
  me: RoomMember;
  memberCount: number;
  /** Songs waiting after the one playing. Closed rooms have none. */
  queuedCount: number;
  nowPlaying: QueueItem | null;
}

/** Messages sent over the Supabase Realtime broadcast channel `room:{roomId}`. */
export type RoomControlMessage =
  | { type: "play" }
  | { type: "pause" }
  | { type: "skip" }
  | { type: "seek"; seconds: number }
  | { type: "time"; itemId: string; seconds: number; playing: boolean; sentAt: number };

export const roomChannelName = (roomId: string) => `room:${roomId}`;
export const ROOM_CONTROL_EVENT = "control";

// ---------------------------------------------------------------------------
// Performances (recordings + score)
// ---------------------------------------------------------------------------

export interface ScoreBreakdown {
  /** 0..1 share of lyric lines where the singer was audible. */
  coverage: number;
  /** 0..1 steadiness of sustained notes. */
  stability: number;
  /** 0..1 how close vocal entries are to lyric line starts. */
  timing: number;
  voicedRatio: number;
}

export interface Performance {
  id: string;
  songId: string;
  roomId: string | null;
  score: number;
  scoreBreakdown: ScoreBreakdown;
  durationMs: number;
  recordingPath: string | null;
  createdAt: string;
  song: { id: string; title: string; artist: string };
}

export interface PerformanceCreate {
  songId: string;
  roomId?: string | null;
  score: number;
  scoreBreakdown: ScoreBreakdown;
  durationMs: number;
  /** Request a signed upload URL for the recording. */
  withRecording: boolean;
  recordingMimeType?: string;
}

export interface PerformanceCreated {
  performance: Performance;
  upload: { path: string; signedUrl: string; token: string } | null;
}

export interface LyricsLookupResult {
  id: number;
  trackName: string;
  artistName: string;
  durationSeconds: number | null;
  syncedLyrics: string | null;
  plainLyrics: string | null;
}

// ---------------------------------------------------------------------------
// Catalog constants
// ---------------------------------------------------------------------------

export const GENRES = ["Pop", "Ballad", "Rock", "R&B", "Rap", "Indie"] as const;
export const LANGUAGES = ["Vietnamese", "English", "Korean", "Chinese", "Japanese", "Other"] as const;
export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
export const SONG_KEYS = ["Original", "Male", "Female", "-1", "-2", "+1", "+2"] as const;
export const ROOM_CODE_LENGTH = 6;
export const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** "Your rooms" lists the most recently joined rooms, at most this many, open rooms first. */
export const MY_ROOMS_LIMIT = 20;
