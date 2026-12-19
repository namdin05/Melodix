// In-memory Melodix backend for building the UI before the database is connected.
// It implements the same MelodixApi surface as the REST client, follows the rules of the
// SQL functions and the Express services (who may control a room, queue limits, playable
// songs, error codes and messages), and persists to a storage adapter so data survives
// reloads and can be shared between browser tabs.
import { ApiError, type MelodixApi } from "../api-client";
import {
  DIFFICULTIES, GENRES, LANGUAGES, MY_ROOMS_LIMIT, ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH, SONG_KEYS,
  type LibraryPersonalUpdate, type LibrarySong, type LyricsLookupResult, type PageResponse,
  type Performance, type PerformanceCreate, type Profile, type QueueItem, type Room,
  type RoomControlMessage, type RoomState, type RoomSummary, type SearchFilters, type Song,
  type SongDetail, type SongWrite, type Tag
} from "../types";
import { extractYoutubeVideoId } from "../youtube";
import {
  createSeedDb, DB_VERSION, demoLyrics, mockId,
  type MockDb, type MockQueueRow, type MockRoomRow, type MockSongRow, type MockUser, type MockUserSongRow
} from "./fixtures";

export { DEMO_ROOM_CODE, DEMO_USERS } from "./fixtures";

/** Synchronous key-value storage: window.localStorage, expo-sqlite's localStorage, or memory. */
export interface MockStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type MockEvent =
  | { type: "auth" }
  | { type: "data" }
  | { type: "room"; roomId: string }
  | { type: "control"; roomId: string; origin: string; message: RoomControlMessage };

/** Carries events to other contexts, such as other browser tabs (BroadcastChannel). */
export interface MockTransport {
  post(event: MockEvent): void;
  subscribe(listener: (event: MockEvent) => void): () => void;
}

/** Where recorded audio goes in mock mode, such as IndexedDB. Without it, recordings are not kept. */
export interface MockRecordings {
  put(path: string, data: Blob): void | Promise<void>;
  url(path: string): string | null | Promise<string | null>;
  remove(path: string): void | Promise<void>;
  /** Called by reset(), which puts back demo data that has no recordings. */
  clear?(): void | Promise<void>;
}

export interface MockBackendOptions {
  storage?: MockStorage;
  /** Where the signed-in account is kept. Defaults to `storage`, so browser tabs share it. */
  sessionStorage?: MockStorage;
  transport?: MockTransport;
  recordings?: MockRecordings;
  /** Artificial delay per call, so loading states can be designed. */
  latencyMs?: number;
  now?: () => Date;
  storageKey?: string;
}

const LRC_TIMESTAMP = /\[\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?\]/;
const MAX_OPEN_ROOMS = 5;
const ROOM_CAPACITY = 100;
const MAX_QUEUED_PER_GUEST = 10;

/** Lowercase, accents removed (đ → d), whitespace collapsed: like normalize_search_text in SQL. */
export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function trigrams(value: string): Set<string> {
  const grams = new Set<string>();
  for (const word of value.split(/[^a-z0-9]+/).filter(Boolean)) {
    const padded = `  ${word} `;
    for (let i = 0; i + 3 <= padded.length; i++) grams.add(padded.slice(i, i + 3));
  }
  return grams;
}

/** pg_trgm-style similarity, used for typo-tolerant search. */
function similarity(a: string, b: string): number {
  const x = trigrams(a);
  const y = trigrams(b);
  if (x.size === 0 || y.size === 0) return 0;
  let shared = 0;
  for (const gram of x) if (y.has(gram)) shared++;
  return shared / (x.size + y.size - shared);
}

const fuzzy = (value: string, query: string) => similarity(value, query) >= 0.3;

const clone = <T>(value: T): T => (value === undefined ? value : JSON.parse(JSON.stringify(value)) as T);

/** Runs storage cleanup that may be async, without letting a failure break the caller. */
function quietly(task: () => void | Promise<void> | undefined) {
  try {
    void Promise.resolve(task()).catch(() => undefined);
  } catch {
    // Best effort: a leftover recording only takes space.
  }
}

export function createMockBackend(options: MockBackendOptions = {}) {
  const prefix = options.storageKey ?? "melodix.mock";
  const dbKey = `${prefix}.db.v${DB_VERSION}`;
  const sessionKey = `${prefix}.session`;
  const memory = new Map<string, string>();
  const storage: MockStorage = options.storage ?? {
    getItem: (key) => memory.get(key) ?? null,
    setItem: (key, value) => { memory.set(key, value); },
    removeItem: (key) => { memory.delete(key); }
  };
  const sessions = options.sessionStorage ?? storage;
  const now = options.now ?? (() => new Date());
  const latency = options.latencyMs ?? 0;

  // ---------------------------------------------------------------------------
  // Events: local listeners plus an optional transport to other tabs.
  // ---------------------------------------------------------------------------
  const listeners = new Set<(event: MockEvent) => void>();
  const dispatch = (event: MockEvent) => { for (const listener of [...listeners]) listener(event); };
  const emit = (event: MockEvent) => {
    dispatch(event);
    options.transport?.post(event);
  };
  options.transport?.subscribe(dispatch);
  const events = {
    subscribe(listener: (event: MockEvent) => void): () => void {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    emit
  };

  // ---------------------------------------------------------------------------
  // Storage
  // ---------------------------------------------------------------------------
  function save(db: MockDb) { storage.setItem(dbKey, JSON.stringify(db)); }
  function load(): MockDb {
    const raw = storage.getItem(dbKey);
    if (raw) {
      try {
        const db = JSON.parse(raw) as MockDb;
        if (db.version === DB_VERSION) return db;
      } catch {
        // Corrupt demo data: fall through and reseed.
      }
    }
    const db = createSeedDb(now());
    save(db);
    return db;
  }
  const nextId = (db: MockDb) => mockId(++db.seq);
  const timestamp = () => now().toISOString();
  const wait = () => (latency > 0 ? new Promise<void>((resolve) => setTimeout(resolve, latency)) : Promise.resolve());

  function sessionUserId(): string | null {
    try {
      const session = JSON.parse(sessions.getItem(sessionKey) ?? "null") as { userId?: string } | null;
      return session?.userId ?? null;
    } catch {
      return null;
    }
  }
  function setSession(userId: string | null) {
    if (userId) sessions.setItem(sessionKey, JSON.stringify({ userId }));
    else sessions.removeItem(sessionKey);
    emit({ type: "auth" });
  }

  // ---------------------------------------------------------------------------
  // Errors and validation, shaped like the Express API's responses
  // ---------------------------------------------------------------------------
  function fail(status: number, code: string, message: string, details?: unknown): never {
    throw new ApiError(status, code, message, details);
  }
  function invalid(path: string, message: string): never {
    return fail(400, "VALIDATION_ERROR", "Invalid request", [{ path, message }]);
  }

  function requireUser(db: MockDb): MockUser {
    const id = sessionUserId();
    const user = id ? db.users.find((u) => u.id === id) : undefined;
    return user ?? fail(401, "UNAUTHORIZED", "Authentication required");
  }
  function requireAdmin(user: MockUser) {
    if (user.role !== "admin") fail(403, "FORBIDDEN", "You do not have permission to perform this action");
  }

  async function read<T>(fn: (db: MockDb, user: MockUser) => T): Promise<T> {
    await wait();
    const db = load();
    return clone(fn(db, requireUser(db)));
  }
  /** Runs a change, saves it, then tells listeners (other tabs refetch after the save). */
  async function write<T>(fn: (db: MockDb, user: MockUser) => T, after?: MockEvent | ((result: T) => MockEvent)): Promise<T> {
    await wait();
    const db = load();
    const result = fn(db, requireUser(db));
    save(db);
    if (after) emit(typeof after === "function" ? after(result) : after);
    return clone(result);
  }

  const text = (value: unknown, path: string, max: number): string => {
    const trimmed = typeof value === "string" ? value.trim() : "";
    if (!trimmed) invalid(path, "Required");
    if (trimmed.length > max) invalid(path, `Must be ${max} characters or fewer`);
    return trimmed;
  };
  const oneOf = (value: string | null | undefined, allowed: readonly string[], path: string): string | null => {
    if (value === null || value === undefined || value === "") return null;
    return allowed.includes(value) ? value : invalid(path, `Must be one of: ${allowed.join(", ")}`);
  };

  // ---------------------------------------------------------------------------
  // Mapping rows to API shapes
  // ---------------------------------------------------------------------------
  function songTags(db: MockDb, row: MockSongRow): Tag[] {
    return row.tagIds
      .map((id) => db.tags.find((t) => t.id === id))
      .filter((t): t is NonNullable<typeof t> => Boolean(t))
      .map((t) => ({ id: t.id, name: t.name }))
      .sort((a, b) => a.name.localeCompare(b.name, "vi"));
  }
  function toSong(db: MockDb, row: MockSongRow, userId: string): Song {
    return {
      id: row.id,
      title: row.title,
      artist: row.artist,
      genre: row.genre,
      language: row.language,
      defaultKey: row.defaultKey,
      difficulty: row.difficulty,
      youtubeUrl: row.youtubeUrl,
      youtubeVideoId: extractYoutubeVideoId(row.youtubeUrl),
      hasSyncedLyrics: row.lyricsLrc ? LRC_TIMESTAMP.test(row.lyricsLrc) : false,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      tags: songTags(db, row),
      inLibrary: db.library.some((e) => e.userId === userId && e.songId === row.id)
    };
  }
  const toDetail = (db: MockDb, row: MockSongRow, userId: string): SongDetail => ({
    ...toSong(db, row, userId),
    lyricsLrc: row.lyricsLrc,
    lyricsOffsetMs: row.lyricsOffsetMs
  });
  function toLibrarySong(db: MockDb, entry: MockUserSongRow): LibrarySong {
    const row = db.songs.find((s) => s.id === entry.songId)!;
    return {
      ...toSong(db, row, entry.userId),
      userSongId: entry.id,
      favorite: entry.favorite,
      preferredKey: entry.preferredKey,
      personalNote: entry.personalNote,
      timesSung: entry.timesSung,
      lastSungAt: entry.lastSungAt,
      addedAt: entry.addedAt
    };
  }
  const toProfile = (user: MockUser): Profile => ({
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    isAnonymous: user.isAnonymous
  });
  const toRoom = (row: MockRoomRow): Room => ({
    id: row.id,
    code: row.code,
    name: row.name,
    hostId: row.hostId,
    status: row.status,
    nowPlayingItemId: row.nowPlayingItemId,
    createdAt: row.createdAt,
    closedAt: row.closedAt
  });
  function toQueueItem(db: MockDb, row: MockQueueRow): QueueItem {
    const song = db.songs.find((s) => s.id === row.songId)!;
    return {
      id: row.id,
      roomId: row.roomId,
      songId: row.songId,
      requestedBy: row.requestedBy,
      singerName: row.singerName,
      position: row.position,
      status: row.status,
      createdAt: row.createdAt,
      song: {
        id: song.id,
        title: song.title,
        artist: song.artist,
        youtubeVideoId: extractYoutubeVideoId(song.youtubeUrl),
        hasSyncedLyrics: song.lyricsLrc ? LRC_TIMESTAMP.test(song.lyricsLrc) : false
      }
    };
  }
  function toPerformance(db: MockDb, row: MockDb["performances"][number]): Performance {
    const song = db.songs.find((s) => s.id === row.songId);
    return {
      id: row.id,
      songId: row.songId,
      roomId: row.roomId,
      score: row.score,
      scoreBreakdown: row.scoreBreakdown,
      durationMs: row.durationMs,
      recordingPath: row.recordingPath,
      createdAt: row.createdAt,
      song: { id: row.songId, title: song?.title ?? "Deleted song", artist: song?.artist ?? "" }
    };
  }

  // ---------------------------------------------------------------------------
  // Search: same matching and ranking as search_catalog_songs / search_library_songs
  // ---------------------------------------------------------------------------
  function searchRank(db: MockDb, row: MockSongRow, query: string): number | null {
    const title = normalizeSearchText(row.title);
    const artist = normalizeSearchText(row.artist);
    const genre = normalizeSearchText(row.genre ?? "");
    const tags = songTags(db, row).map((t) => normalizeSearchText(t.name));
    const sim = (value: string) => similarity(value, query) * 10;
    const bestTag = Math.max(0, ...tags.map((t) => similarity(t, query)));
    if (title === query) return 1000;
    if (title.startsWith(query)) return 900 + sim(title);
    if (title.includes(query)) return 800 + sim(title);
    if (fuzzy(title, query)) return 700 + sim(title);
    if (artist === query) return 600;
    if (artist.startsWith(query)) return 550 + sim(artist);
    if (artist.includes(query)) return 500 + sim(artist);
    if (fuzzy(artist, query)) return 450 + sim(artist);
    if (tags.includes(query)) return 400;
    if (tags.some((t) => t.includes(query))) return 350 + bestTag * 10;
    if (tags.some((t) => fuzzy(t, query))) return 300 + bestTag * 10;
    if (genre === query) return 250;
    if (genre && genre.includes(query)) return 200;
    return null;
  }

  const listOf = (value: string | undefined) =>
    (value ?? "").split(",").map((v) => v.trim().toLowerCase()).filter(Boolean);

  function matchesFilters(db: MockDb, row: MockSongRow, filters: SearchFilters, preferredKey?: string | null): boolean {
    const genres = listOf(filters.genre);
    const languages = listOf(filters.language);
    const difficulties = listOf(filters.difficulty);
    const keys = listOf(filters.key);
    if (filters.playable && !extractYoutubeVideoId(row.youtubeUrl)) return false;
    if (genres.length && !genres.includes((row.genre ?? "").toLowerCase())) return false;
    if (languages.length && !languages.includes((row.language ?? "").toLowerCase())) return false;
    if (difficulties.length && !difficulties.includes((row.difficulty ?? "").toLowerCase())) return false;
    if (keys.length && !keys.includes((preferredKey ?? row.defaultKey ?? "").toLowerCase())) return false;
    if (filters.tags?.length) {
      const names = songTags(db, row).map((t) => normalizeSearchText(t.name));
      if (!filters.tags.every((tag) => names.includes(normalizeSearchText(tag)))) return false;
    }
    return true;
  }

  function paginate<T>(items: T[], filters: SearchFilters): PageResponse<T> {
    const limit = Math.min(Math.max(1, Math.trunc(filters.limit ?? 20)), 100);
    const page = Math.max(1, Math.trunc(filters.page ?? 1));
    const total = items.length;
    return {
      data: items.slice((page - 1) * limit, page * limit),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) }
    };
  }

  const byText = (a: string, b: string) => a.localeCompare(b, "vi", { sensitivity: "base" });
  const desc = (a: string | null, b: string | null) => (b ?? "").localeCompare(a ?? "");

  // ---------------------------------------------------------------------------
  // Rooms: same rules as create_room, join_room, enqueue_song, reorder_queue,
  // advance_queue and close_room
  // ---------------------------------------------------------------------------
  const member = (db: MockDb, roomId: string, userId: string) =>
    db.members.find((m) => m.roomId === roomId && m.userId === userId);
  const isHost = (db: MockDb, roomId: string, userId: string) =>
    db.rooms.some((r) => r.id === roomId && r.hostId === userId);

  function activeQueue(db: MockDb, roomId: string): QueueItem[] {
    const items = db.queue
      .filter((q) => q.roomId === roomId && (q.status === "playing" || q.status === "queued"))
      .sort((a, b) => a.position - b.position || a.createdAt.localeCompare(b.createdAt))
      .map((q) => toQueueItem(db, q));
    return [...items.filter((i) => i.status === "playing"), ...items.filter((i) => i.status === "queued")];
  }
  function roomState(db: MockDb, room: MockRoomRow, userId: string): RoomState {
    const members = db.members
      .filter((m) => m.roomId === room.id)
      .sort((a, b) => a.joinedAt.localeCompare(b.joinedAt));
    const me = members.find((m) => m.userId === userId);
    if (!me) fail(404, "ROOM_NOT_FOUND", "Room not found or you have not joined it");
    return { room: toRoom(room), me: me!, members, queue: activeQueue(db, room.id) };
  }
  function newRoomCode(db: MockDb): string {
    for (;;) {
      let code = "";
      for (let i = 0; i < ROOM_CODE_LENGTH; i++) code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
      if (!db.rooms.some((r) => r.code === code)) return code;
    }
  }
  const queuedIn = (db: MockDb, roomId: string) =>
    db.queue.filter((q) => q.roomId === roomId && q.status === "queued").sort((a, b) => a.position - b.position || a.createdAt.localeCompare(b.createdAt));

  function songWrite(db: MockDb, input: Partial<SongWrite>, partial: boolean): Partial<MockSongRow> {
    const out: Partial<MockSongRow> = {};
    if (!partial || input.title !== undefined) out.title = text(input.title, "body.title", 200);
    if (!partial || input.artist !== undefined) out.artist = text(input.artist, "body.artist", 200);
    if (!partial || input.genre !== undefined) out.genre = oneOf(input.genre, GENRES, "body.genre");
    if (!partial || input.language !== undefined) out.language = oneOf(input.language, LANGUAGES, "body.language");
    if (!partial || input.difficulty !== undefined) out.difficulty = oneOf(input.difficulty, DIFFICULTIES, "body.difficulty");
    if (!partial || input.defaultKey !== undefined) out.defaultKey = oneOf(input.defaultKey, SONG_KEYS, "body.defaultKey");
    if (!partial || input.youtubeUrl !== undefined) {
      const url = input.youtubeUrl?.trim() || null;
      const id = extractYoutubeVideoId(url);
      if (url && !id) invalid("body.youtubeUrl", "Must be a YouTube video link");
      out.youtubeUrl = id ? `https://www.youtube.com/watch?v=${id}` : null;
    }
    if (!partial || input.lyricsLrc !== undefined) {
      const lrc = input.lyricsLrc?.trim() || null;
      if (lrc && lrc.length > 100_000) invalid("body.lyricsLrc", "Lyrics are too long");
      out.lyricsLrc = lrc;
    }
    if (!partial || input.lyricsOffsetMs !== undefined) {
      const offset = Math.trunc(input.lyricsOffsetMs ?? 0);
      if (offset < -30_000 || offset > 30_000) invalid("body.lyricsOffsetMs", "Must be between -30000 and 30000");
      out.lyricsOffsetMs = offset;
    }
    if (!partial || input.tagIds !== undefined) {
      const ids = [...new Set(input.tagIds ?? [])];
      if (ids.some((id) => !db.tags.some((t) => t.id === id))) invalid("body.tagIds", "Unknown tag");
      out.tagIds = ids;
    }
    return out;
  }

  // ---------------------------------------------------------------------------
  // The API, same shape as createApiClient()
  // ---------------------------------------------------------------------------
  const api: MelodixApi = {
    async request<T>(path: string): Promise<T> {
      if (path === "/me") return (await api.me()) as unknown as T;
      return fail(501, "NOT_MOCKED", `No mock for ${path}`);
    },

    me: () => read((_db, user) => ({ data: toProfile(user) })),

    songs: {
      catalog: (filters) => read((db, user) => {
        const query = filters.q ? normalizeSearchText(filters.q) : "";
        const ranked = db.songs
          .map((row) => ({ row, rank: query ? searchRank(db, row, query) : 0 }))
          .filter((r): r is { row: MockSongRow; rank: number } => r.rank !== null && matchesFilters(db, r.row, filters));
        const sort = filters.sort ?? "recently_added";
        ranked.sort((a, b) =>
          (b.rank - a.rank)
          || (sort === "name_asc" ? byText(a.row.title, b.row.title) : 0)
          || (sort === "artist_asc" ? byText(a.row.artist, b.row.artist) || byText(a.row.title, b.row.title) : 0)
          || desc(a.row.createdAt, b.row.createdAt)
          || Number(b.row.id) - Number(a.row.id));
        return paginate(ranked.map((r) => toSong(db, r.row, user.id)), filters);
      }),
      detail: (id) => read((db, user) => {
        const row = db.songs.find((s) => s.id === id);
        return { data: toDetail(db, row ?? fail(404, "SONG_NOT_FOUND", "Song not found"), user.id) };
      }),
      tags: () => read((db) => ({ data: db.tags.map((t) => ({ id: t.id, name: t.name })).sort((a, b) => byText(a.name, b.name)) }))
    },

    library: {
      list: (filters) => read((db, user) => {
        const query = filters.q ? normalizeSearchText(filters.q) : "";
        const ranked = db.library
          .filter((e) => e.userId === user.id && (filters.favorite === undefined || e.favorite === filters.favorite))
          .map((entry) => {
            const row = db.songs.find((s) => s.id === entry.songId)!;
            return { entry, row, rank: query ? searchRank(db, row, query) : 0 };
          })
          .filter((r): r is { entry: MockUserSongRow; row: MockSongRow; rank: number } =>
            r.rank !== null && matchesFilters(db, r.row, filters, r.entry.preferredKey));
        const sort = filters.sort ?? "recently_added";
        ranked.sort((a, b) =>
          (b.rank - a.rank)
          || (sort === "name_asc" ? byText(a.row.title, b.row.title) : 0)
          || (sort === "artist_asc" ? byText(a.row.artist, b.row.artist) || byText(a.row.title, b.row.title) : 0)
          || (sort === "most_sung" ? b.entry.timesSung - a.entry.timesSung : 0)
          || (sort === "recently_sung" ? desc(a.entry.lastSungAt, b.entry.lastSungAt) : 0)
          || (sort === "favorites_first" ? Number(b.entry.favorite) - Number(a.entry.favorite) || byText(a.row.title, b.row.title) : 0)
          || desc(a.entry.addedAt, b.entry.addedAt));
        return paginate(ranked.map((r) => toLibrarySong(db, r.entry)), filters);
      }),
      add: (songId) => write((db, user) => {
        if (!db.songs.some((s) => s.id === songId)) fail(404, "SONG_NOT_FOUND", "Song not found");
        let entry = db.library.find((e) => e.userId === user.id && e.songId === songId);
        if (!entry) {
          entry = {
            id: nextId(db), userId: user.id, songId, favorite: false, preferredKey: null,
            personalNote: null, timesSung: 0, lastSungAt: null, addedAt: timestamp()
          };
          db.library.push(entry);
        }
        return { data: toLibrarySong(db, entry) };
      }),
      remove: (songId) => write((db, user) => {
        const index = db.library.findIndex((e) => e.userId === user.id && e.songId === songId);
        if (index < 0) fail(404, "LIBRARY_SONG_NOT_FOUND", "Song is not in your library");
        db.library.splice(index, 1);
        return undefined;
      }),
      update: (songId, input: LibraryPersonalUpdate) => write((db, user) => {
        const entry = db.library.find((e) => e.userId === user.id && e.songId === songId)
          ?? fail(404, "LIBRARY_SONG_NOT_FOUND", "Song is not in your library");
        if (input.favorite !== undefined) entry.favorite = input.favorite;
        if (input.preferredKey !== undefined) entry.preferredKey = oneOf(input.preferredKey, SONG_KEYS, "body.preferredKey");
        if (input.personalNote !== undefined) {
          const note = input.personalNote?.trim() || null;
          if (note && note.length > 1000) invalid("body.personalNote", "Must be 1000 characters or fewer");
          entry.personalNote = note;
        }
        return { data: toLibrarySong(db, entry) };
      }),
      markSung: (songId) => write((db, user) => {
        const entry = db.library.find((e) => e.userId === user.id && e.songId === songId)
          ?? fail(404, "LIBRARY_SONG_NOT_FOUND", "Song is not in your library");
        entry.timesSung += 1;
        entry.lastSungAt = timestamp();
        return { data: toLibrarySong(db, entry) };
      })
    },

    admin: {
      dashboard: () => read((db, user) => {
        requireAdmin(user);
        const recentlyAdded = [...db.songs]
          .sort((a, b) => desc(a.createdAt, b.createdAt))
          .slice(0, 5)
          .map((row) => toSong(db, row, user.id));
        return { data: { totalSongs: db.songs.length, totalTags: db.tags.length, recentlyAdded } };
      }),
      createSong: (input) => write((db, user) => {
        requireAdmin(user);
        const fields = songWrite(db, input, false) as Omit<MockSongRow, "id" | "createdAt" | "updatedAt">;
        const id = String(Math.max(0, ...db.songs.map((s) => Number(s.id))) + 1);
        const row: MockSongRow = { ...fields, id, createdAt: timestamp(), updatedAt: timestamp() };
        db.songs.push(row);
        return { data: toDetail(db, row, user.id) };
      }, { type: "data" }),
      updateSong: (id, input) => write((db, user) => {
        requireAdmin(user);
        const row = db.songs.find((s) => s.id === id) ?? fail(404, "SONG_NOT_FOUND", "Song not found");
        Object.assign(row, songWrite(db, input, true), { updatedAt: timestamp() });
        return { data: toDetail(db, row, user.id) };
      }, { type: "data" }),
      deleteSong: (id) => write((db, user) => {
        requireAdmin(user);
        if (!db.songs.some((s) => s.id === id)) fail(404, "SONG_NOT_FOUND", "Song not found");
        const removedItems = new Set(db.queue.filter((q) => q.songId === id).map((q) => q.id));
        db.songs = db.songs.filter((s) => s.id !== id);
        db.library = db.library.filter((e) => e.songId !== id);
        db.performances = db.performances.filter((p) => p.songId !== id);
        db.queue = db.queue.filter((q) => q.songId !== id);
        for (const room of db.rooms) if (room.nowPlayingItemId && removedItems.has(room.nowPlayingItemId)) room.nowPlayingItemId = null;
        return undefined;
      }, { type: "data" }),
      createTag: (name) => write((db, user) => {
        requireAdmin(user);
        const value = text(name, "body.name", 40);
        if (db.tags.some((t) => normalizeSearchText(t.name) === normalizeSearchText(value))) fail(409, "CONFLICT", "Resource already exists");
        const tag = { id: String(Math.max(0, ...db.tags.map((t) => Number(t.id))) + 1), name: value, createdAt: timestamp() };
        db.tags.push(tag);
        return { data: { id: tag.id, name: tag.name } };
      }, { type: "data" }),
      updateTag: (id, name) => write((db, user) => {
        requireAdmin(user);
        const tag = db.tags.find((t) => t.id === id) ?? fail(404, "TAG_NOT_FOUND", "Tag not found");
        const value = text(name, "body.name", 40);
        if (db.tags.some((t) => t.id !== id && normalizeSearchText(t.name) === normalizeSearchText(value))) fail(409, "CONFLICT", "Resource already exists");
        tag.name = value;
        return { data: { id: tag.id, name: tag.name } };
      }, { type: "data" }),
      deleteTag: (id) => write((db, user) => {
        requireAdmin(user);
        if (!db.tags.some((t) => t.id === id)) fail(404, "TAG_NOT_FOUND", "Tag not found");
        db.tags = db.tags.filter((t) => t.id !== id);
        for (const song of db.songs) song.tagIds = song.tagIds.filter((t) => t !== id);
        return undefined;
      }, { type: "data" }),
      lookupLyrics: (input) => read((_db, user) => {
        requireAdmin(user);
        const language = normalizeSearchText(input.title) === input.title.trim().toLowerCase() ? "en" : "vi";
        const results: LyricsLookupResult[] = [
          {
            id: 9_000_001,
            trackName: input.title,
            artistName: input.artist,
            durationSeconds: input.durationSeconds ?? 214,
            syncedLyrics: demoLyrics(language),
            plainLyrics: null
          },
          {
            id: 9_000_002,
            trackName: `${input.title} (Live)`,
            artistName: input.artist,
            durationSeconds: input.durationSeconds ? input.durationSeconds + 25 : 239,
            syncedLyrics: null,
            plainLyrics: demoLyrics(language).split("\n").slice(1).map((l) => l.replace(LRC_TIMESTAMP, "")).join("\n")
          }
        ];
        return { data: results };
      })
    },

    rooms: {
      // Same as GET /api/rooms: the caller's most recent memberships, then open rooms first.
      mine: () => read((db, user) => {
        const summaries = db.members
          .filter((m) => m.userId === user.id)
          .sort((a, b) => b.joinedAt.localeCompare(a.joinedAt))
          .slice(0, MY_ROOMS_LIMIT)
          .map((me): RoomSummary => {
            const room = db.rooms.find((r) => r.id === me.roomId)!;
            const queue = room.status === "open" ? activeQueue(db, room.id) : [];
            return {
              room: toRoom(room),
              me,
              memberCount: db.members.filter((m) => m.roomId === room.id).length,
              queuedCount: queue.filter((q) => q.status === "queued").length,
              nowPlaying: queue.find((q) => q.status === "playing") ?? null
            };
          });
        return { data: summaries.sort((a, b) => Number(b.room.status === "open") - Number(a.room.status === "open")) };
      }),
      create: (input) => write((db, user) => {
        const name = text(input.name, "body.name", 80);
        const displayName = text(input.displayName, "body.displayName", 40);
        if (db.rooms.filter((r) => r.hostId === user.id && r.status === "open").length >= MAX_OPEN_ROOMS) {
          fail(409, "CONFLICT", "Too many open rooms; close one first");
        }
        const room: MockRoomRow = {
          id: nextId(db), code: newRoomCode(db), name, hostId: user.id, status: "open",
          nowPlayingItemId: null, createdAt: timestamp(), closedAt: null
        };
        db.rooms.push(room);
        db.members.push({ roomId: room.id, userId: user.id, displayName, role: "host", joinedAt: timestamp() });
        return { data: roomState(db, room, user.id) };
      }),
      join: (input) => write((db, user) => {
        const code = String(input.code ?? "").trim().toUpperCase();
        if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) invalid("body.code", "Room codes have 6 letters or digits");
        const displayName = text(input.displayName, "body.displayName", 40);
        const room = db.rooms.find((r) => r.code === code && r.status === "open")
          ?? fail(404, "NOT_FOUND", "Room not found or closed");
        const existing = member(db, room.id, user.id);
        if (existing) existing.displayName = displayName;
        else {
          if (db.members.filter((m) => m.roomId === room.id).length >= ROOM_CAPACITY) fail(409, "CONFLICT", "Room is full");
          db.members.push({ roomId: room.id, userId: user.id, displayName, role: room.hostId === user.id ? "host" : "guest", joinedAt: timestamp() });
        }
        return { data: roomState(db, room, user.id) };
      }, (result) => ({ type: "room", roomId: result.data.room.id })),
      state: (code) => read((db, user) => {
        const room = db.rooms.find((r) => r.code === code.trim().toUpperCase());
        if (!room || !member(db, room.id, user.id)) fail(404, "ROOM_NOT_FOUND", "Room not found or you have not joined it");
        return { data: roomState(db, room!, user.id) };
      }),
      close: (roomId) => write((db, user) => {
        if (!isHost(db, roomId, user.id)) fail(403, "FORBIDDEN", "Only the host can close the room");
        const room = db.rooms.find((r) => r.id === roomId)!;
        for (const item of db.queue) {
          if (item.roomId === roomId && (item.status === "queued" || item.status === "playing")) {
            item.status = "skipped";
            item.finishedAt = timestamp();
          }
        }
        room.status = "closed";
        room.closedAt = timestamp();
        room.nowPlayingItemId = null;
        return { data: toRoom(room) };
      }, { type: "room", roomId }),
      enqueue: (roomId, input) => write((db, user) => {
        const me = member(db, roomId, user.id) ?? fail(403, "FORBIDDEN", "Join the room first");
        const room = db.rooms.find((r) => r.id === roomId && r.status === "open") ?? fail(404, "NOT_FOUND", "Room not found or closed");
        const song = db.songs.find((s) => s.id === input.songId);
        if (!song || !extractYoutubeVideoId(song.youtubeUrl)) fail(404, "NOT_FOUND", "Song is not available for karaoke");
        const host = room.hostId === user.id;
        if (!host && db.queue.filter((q) => q.roomId === roomId && q.requestedBy === user.id && q.status === "queued").length >= MAX_QUEUED_PER_GUEST) {
          fail(409, "CONFLICT", "You already have 10 songs in the queue");
        }
        const singerName = input.singerName?.trim() ? text(input.singerName, "body.singerName", 40) : me.displayName;
        const position = Math.max(0, ...db.queue.filter((q) => q.roomId === roomId).map((q) => q.position)) + 1;
        const item: MockQueueRow = {
          id: nextId(db), roomId, songId: input.songId, requestedBy: user.id, singerName, position,
          status: "queued", createdAt: timestamp(), startedAt: null, finishedAt: null
        };
        db.queue.push(item);
        return { data: toQueueItem(db, item) };
      }, { type: "room", roomId }),
      move: (roomId, itemId, position) => write((db, user) => {
        if (!isHost(db, roomId, user.id)) fail(403, "FORBIDDEN", "Only the host can reorder the queue");
        const queued = queuedIn(db, roomId);
        const item = queued.find((q) => q.id === itemId) ?? fail(404, "NOT_FOUND", "Queue item not found");
        const others = queued.filter((q) => q.id !== itemId);
        const index = Math.min(Math.max(1, Math.trunc(position)), others.length + 1) - 1;
        others.splice(index, 0, item);
        const base = Math.min(...queued.map((q) => q.position));
        others.forEach((q, i) => { q.position = base + i; });
        return { data: queuedIn(db, roomId).map((q) => toQueueItem(db, q)) };
      }, { type: "room", roomId }),
      remove: (roomId, itemId) => write((db, user) => {
        const item = db.queue.find((q) => q.id === itemId && q.roomId === roomId);
        const allowed = item && (isHost(db, roomId, user.id) || (item.requestedBy === user.id && item.status === "queued"));
        if (!item || !allowed) fail(404, "QUEUE_ITEM_NOT_FOUND", "Queue item not found, already playing, or not yours to remove");
        db.queue = db.queue.filter((q) => q.id !== itemId);
        for (const room of db.rooms) if (room.nowPlayingItemId === itemId) room.nowPlayingItemId = null;
        return undefined;
      }, { type: "room", roomId }),
      advance: (roomId, input = {}) => write((db, user) => {
        if (!isHost(db, roomId, user.id)) fail(403, "FORBIDDEN", "Only the host can control playback");
        const room = db.rooms.find((r) => r.id === roomId)!;
        const current = () => db.queue.find((q) => q.id === room.nowPlayingItemId);
        // Stale guard: another screen already moved the queue on.
        if (input.fromItemId && room.nowPlayingItemId !== input.fromItemId) {
          const playing = current();
          return { data: playing ? toQueueItem(db, playing) : null };
        }
        for (const item of db.queue) {
          if (item.roomId === roomId && item.status === "playing") {
            item.status = input.skip ? "skipped" : "done";
            item.finishedAt = timestamp();
          }
        }
        const next = queuedIn(db, roomId)[0];
        if (next) {
          next.status = "playing";
          next.startedAt = timestamp();
        }
        room.nowPlayingItemId = next?.id ?? null;
        return { data: next ? toQueueItem(db, next) : null };
      }, { type: "room", roomId })
    },

    performances: {
      create: (input: PerformanceCreate) => write((db, user) => {
        if (!Number.isInteger(input.score) || input.score < 0 || input.score > 100) invalid("body.score", "Must be a whole number from 0 to 100");
        if (input.durationMs < 0 || input.durationMs > 1_800_000) invalid("body.durationMs", "Must be at most 30 minutes");
        if (!db.songs.some((s) => s.id === input.songId)) fail(404, "SONG_NOT_FOUND", "Song not found");
        if (input.roomId && !member(db, input.roomId, user.id)) fail(403, "FORBIDDEN", "You do not have permission to perform this action");
        const id = nextId(db);
        const mime = input.recordingMimeType ?? "audio/webm";
        const ext = mime.includes("ogg") ? "ogg" : mime.includes("mp4") || mime.includes("m4a") ? "m4a" : mime.includes("mpeg") ? "mp3" : mime.includes("wav") ? "wav" : "webm";
        const recordingPath = input.withRecording ? `${user.id}/${id}.${ext}` : null;
        const row = {
          id, userId: user.id, songId: input.songId, roomId: input.roomId ?? null, score: input.score,
          scoreBreakdown: input.scoreBreakdown, durationMs: Math.round(input.durationMs), recordingPath, createdAt: timestamp()
        };
        db.performances.push(row);
        // Same as the performances_count_sung trigger: only songs already in the library.
        const entry = db.library.find((e) => e.userId === user.id && e.songId === input.songId);
        if (entry) {
          entry.timesSung += 1;
          entry.lastSungAt = row.createdAt;
        }
        return {
          data: {
            performance: toPerformance(db, row),
            upload: recordingPath ? { path: recordingPath, signedUrl: `mock://recordings/${recordingPath}`, token: "mock" } : null
          }
        };
      }),
      mine: (page = 1) => read((db, user) => paginate(
        db.performances
          .filter((p) => p.userId === user.id)
          .sort((a, b) => desc(a.createdAt, b.createdAt))
          .map((p) => toPerformance(db, p)),
        { page, limit: 20 }
      )),
      recordingUrl: async (id) => {
        const path = await read((db, user) => {
          const row = db.performances.find((p) => p.id === id && p.userId === user.id) ?? fail(404, "PERFORMANCE_NOT_FOUND", "Performance not found");
          return row.recordingPath;
        });
        const url = path ? await options.recordings?.url(path) : null;
        if (!url) fail(404, "RECORDING_NOT_FOUND", "This performance has no recording");
        return { data: { url, expiresIn: 3600 } };
      },
      remove: (id) => write((db, user) => {
        const row = db.performances.find((p) => p.id === id && p.userId === user.id) ?? fail(404, "PERFORMANCE_NOT_FOUND", "Performance not found");
        const path = row.recordingPath;
        if (path) quietly(() => options.recordings?.remove(path));
        db.performances = db.performances.filter((p) => p.id !== id);
        return undefined;
      })
    }
  };

  // ---------------------------------------------------------------------------
  // Auth: stands in for Supabase Auth. Any password works for existing accounts.
  // ---------------------------------------------------------------------------
  const auth = {
    currentUser(): Profile | null {
      const id = sessionUserId();
      const user = id ? load().users.find((u) => u.id === id) : undefined;
      return user ? toProfile(user) : null;
    },
    async signIn(email: string, password: string): Promise<Profile> {
      await wait();
      const user = load().users.find((u) => u.email !== null && u.email.toLowerCase() === email.trim().toLowerCase());
      if (!user || !password) throw new Error("Email or password is incorrect");
      setSession(user.id);
      return toProfile(user);
    },
    /** Demo shortcut: become one of the seeded people. */
    async signInAs(userId: string): Promise<Profile> {
      const user = load().users.find((u) => u.id === userId);
      if (!user) throw new Error("Unknown demo account");
      setSession(user.id);
      return toProfile(user);
    },
    async register(input: { email: string; password: string; displayName?: string }): Promise<Profile> {
      await wait();
      const db = load();
      const email = input.email.trim().toLowerCase();
      if (db.users.some((u) => u.email?.toLowerCase() === email)) throw new Error("An account already exists for this email");
      const user: MockUser = {
        id: nextId(db), email, displayName: input.displayName?.trim() || email.split("@")[0] || "Singer",
        role: "user", isAnonymous: false
      };
      db.users.push(user);
      save(db);
      setSession(user.id);
      return toProfile(user);
    },
    async signInAsGuest(displayName: string): Promise<Profile> {
      await wait();
      const db = load();
      const user: MockUser = { id: nextId(db), email: null, displayName: displayName.trim() || "Guest", role: "user", isAnonymous: true };
      db.users.push(user);
      save(db);
      setSession(user.id);
      return toProfile(user);
    },
    async signOut(): Promise<void> {
      setSession(null);
    },
    subscribe(listener: () => void): () => void {
      return events.subscribe((event) => { if (event.type === "auth") listener(); });
    }
  };

  /** Puts the seeded demo data back. Keeps the session when the account still exists. */
  function reset() {
    quietly(() => options.recordings?.clear?.());
    storage.removeItem(dbKey);
    load();
    emit({ type: "data" });
    emit({ type: "auth" });
  }

  return { api, auth, events, reset };
}

export type MockBackend = ReturnType<typeof createMockBackend>;
