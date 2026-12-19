// Typed client for the Melodix REST API, shared by web and mobile.
// Platform specifics (base URL, where the Supabase session lives) are injected.
import type {
  ApiEnvelope, LibraryPersonalUpdate, LibrarySong, LyricsLookupResult, PageResponse, Performance,
  PerformanceCreate, PerformanceCreated, Profile, QueueItem, Room, RoomState, RoomSummary, SearchFilters, Song,
  SongDetail, SongWrite, Tag
} from "./types";

export class ApiError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string, public readonly details?: unknown) {
    super(message);
    this.name = "ApiError";
  }
}

export interface ApiClientOptions {
  baseUrl: string;
  getAccessToken: () => Promise<string | null | undefined>;
  fetch?: typeof fetch;
}

type QueryValue = string | number | boolean | string[] | undefined;

export function searchString(values: Record<string, QueryValue>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined || value === "" || (Array.isArray(value) && value.length === 0)) continue;
    if (Array.isArray(value)) value.forEach((item) => params.append(key, item));
    else params.set(key, String(value));
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}

function filterQuery(filters: SearchFilters = {}) {
  return searchString({
    q: filters.q,
    genre: filters.genre,
    language: filters.language,
    difficulty: filters.difficulty,
    tags: filters.tags,
    key: filters.key,
    favorite: filters.favorite,
    playable: filters.playable,
    sort: filters.sort,
    page: filters.page,
    limit: filters.limit
  });
}

export function createApiClient(options: ApiClientOptions) {
  const doFetch = options.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args));

  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = await options.getAccessToken();
    if (!token) throw new ApiError(401, "UNAUTHORIZED", "Authentication required");
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${token}`);
    if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");

    const response = await doFetch(`${options.baseUrl}${path}`, { ...init, headers });
    if (response.status === 204) return undefined as T;
    const payload = await response.json().catch(() => ({})) as { error?: { code?: string; message?: string; details?: unknown } };
    if (!response.ok) {
      throw new ApiError(response.status, payload.error?.code ?? "REQUEST_FAILED", payload.error?.message ?? "Request failed", payload.error?.details);
    }
    return payload as T;
  }

  const json = (method: string, body?: unknown): RequestInit =>
    body === undefined ? { method } : { method, body: JSON.stringify(body) };
  const sig = (signal?: AbortSignal): RequestInit => (signal ? { signal } : {});

  return {
    request,
    me: () => request<ApiEnvelope<Profile>>("/me"),

    songs: {
      catalog: (filters: SearchFilters, signal?: AbortSignal) => request<PageResponse<Song>>(`/songs${filterQuery(filters)}`, sig(signal)),
      detail: (id: string, signal?: AbortSignal) => request<ApiEnvelope<SongDetail>>(`/songs/${id}`, sig(signal)),
      tags: () => request<ApiEnvelope<Tag[]>>("/tags")
    },

    library: {
      list: (filters: SearchFilters, signal?: AbortSignal) => request<PageResponse<LibrarySong>>(`/library${filterQuery(filters)}`, sig(signal)),
      add: (songId: string) => request<ApiEnvelope<unknown>>(`/library/${songId}`, json("POST")),
      remove: (songId: string) => request<void>(`/library/${songId}`, json("DELETE")),
      update: (songId: string, input: LibraryPersonalUpdate) => request<ApiEnvelope<unknown>>(`/library/${songId}`, json("PATCH", input)),
      markSung: (songId: string) => request<ApiEnvelope<unknown>>(`/library/${songId}/sung`, json("POST"))
    },

    admin: {
      dashboard: () => request<ApiEnvelope<{ totalSongs: number; totalTags: number; recentlyAdded: Song[] }>>("/admin/dashboard"),
      createSong: (input: SongWrite) => request<ApiEnvelope<SongDetail>>("/admin/songs", json("POST", input)),
      updateSong: (id: string, input: Partial<SongWrite>) => request<ApiEnvelope<SongDetail>>(`/admin/songs/${id}`, json("PATCH", input)),
      deleteSong: (id: string) => request<void>(`/admin/songs/${id}`, json("DELETE")),
      createTag: (name: string) => request<ApiEnvelope<Tag>>("/admin/tags", json("POST", { name })),
      updateTag: (id: string, name: string) => request<ApiEnvelope<Tag>>(`/admin/tags/${id}`, json("PATCH", { name })),
      deleteTag: (id: string) => request<void>(`/admin/tags/${id}`, json("DELETE")),
      lookupLyrics: (input: { title: string; artist: string; durationSeconds?: number }) =>
        request<ApiEnvelope<LyricsLookupResult[]>>(`/admin/lyrics/lookup${searchString({ title: input.title, artist: input.artist, duration: input.durationSeconds })}`)
    },

    rooms: {
      /** Rooms the caller has joined: open first, then the most recently joined. */
      mine: (signal?: AbortSignal) => request<ApiEnvelope<RoomSummary[]>>("/rooms", sig(signal)),
      create: (input: { name: string; displayName: string }) => request<ApiEnvelope<RoomState>>("/rooms", json("POST", input)),
      join: (input: { code: string; displayName: string }) => request<ApiEnvelope<RoomState>>("/rooms/join", json("POST", input)),
      state: (code: string, signal?: AbortSignal) => request<ApiEnvelope<RoomState>>(`/rooms/${encodeURIComponent(code)}`, sig(signal)),
      close: (roomId: string) => request<ApiEnvelope<Room>>(`/rooms/${roomId}/close`, json("POST")),
      enqueue: (roomId: string, input: { songId: string; singerName?: string }) => request<ApiEnvelope<QueueItem>>(`/rooms/${roomId}/queue`, json("POST", input)),
      move: (roomId: string, itemId: string, position: number) => request<ApiEnvelope<QueueItem[]>>(`/rooms/${roomId}/queue/${itemId}`, json("PATCH", { position })),
      remove: (roomId: string, itemId: string) => request<void>(`/rooms/${roomId}/queue/${itemId}`, json("DELETE")),
      advance: (roomId: string, input: { fromItemId?: string | null; skip?: boolean } = {}) =>
        request<ApiEnvelope<QueueItem | null>>(`/rooms/${roomId}/advance`, json("POST", input))
    },

    performances: {
      create: (input: PerformanceCreate) => request<ApiEnvelope<PerformanceCreated>>("/performances", json("POST", input)),
      mine: (page = 1) => request<PageResponse<Performance>>(`/performances${searchString({ page })}`),
      recordingUrl: (id: string) => request<ApiEnvelope<{ url: string; expiresIn: number }>>(`/performances/${id}/recording`),
      remove: (id: string) => request<void>(`/performances/${id}`, json("DELETE"))
    }
  };
}

export type MelodixApi = ReturnType<typeof createApiClient>;

/** TanStack Query keys, shared so web and mobile invalidate the same caches. */
export const queryKeys = {
  me: ["me"] as const,
  songs: ["songs"] as const,
  catalog: (filters: SearchFilters) => ["songs", "catalog", filters] as const,
  song: (id: string) => ["songs", "detail", id] as const,
  library: (filters: SearchFilters) => ["library", filters] as const,
  libraryAll: ["library"] as const,
  tags: ["tags"] as const,
  adminDashboard: ["admin", "dashboard"] as const,
  room: (code: string) => ["rooms", code] as const,
  myRooms: ["rooms", "mine"] as const,
  performances: (page = 1) => ["performances", page] as const,
  performancesAll: ["performances"] as const
};
