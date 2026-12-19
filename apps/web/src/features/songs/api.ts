import { apiRequest, searchString } from "@/lib/api-client";
import type { ApiEnvelope, PageResponse } from "@/types/api";
import type { LibrarySong, SearchFilters, Song, SongWrite, Tag } from "./types";

function query(filters: SearchFilters = {}) {
  return searchString({
    q: filters.q,
    genre: filters.genre,
    language: filters.language,
    difficulty: filters.difficulty,
    tags: filters.tags,
    key: filters.key,
    favorite: filters.favorite,
    sort: filters.sort,
    page: filters.page,
    limit: filters.limit
  });
}

export const songApi = {
  catalog: (filters: SearchFilters, signal?: AbortSignal) => apiRequest<PageResponse<Song>>(`/songs${query(filters)}`, { signal }),
  detail: (id: string, signal?: AbortSignal) => apiRequest<ApiEnvelope<Song>>(`/songs/${id}`, { signal }),
  tags: () => apiRequest<ApiEnvelope<Tag[]>>("/tags"),
  library: (filters: SearchFilters, signal?: AbortSignal) => apiRequest<PageResponse<LibrarySong>>(`/library${query(filters)}`, { signal }),
  add: (songId: string) => apiRequest<ApiEnvelope<unknown>>(`/library/${songId}`, { method: "POST" }),
  remove: (songId: string) => apiRequest<void>(`/library/${songId}`, { method: "DELETE" }),
  updatePersonal: (songId: string, input: { favorite?: boolean; preferredKey?: string | null; personalNote?: string | null }) => apiRequest<ApiEnvelope<unknown>>(`/library/${songId}`, { method: "PATCH", body: JSON.stringify(input) }),
  markSung: (songId: string) => apiRequest<ApiEnvelope<unknown>>(`/library/${songId}/sung`, { method: "POST" }),
  create: (input: SongWrite) => apiRequest<ApiEnvelope<Song>>("/admin/songs", { method: "POST", body: JSON.stringify(input) }),
  update: (id: string, input: Partial<SongWrite>) => apiRequest<ApiEnvelope<Song>>(`/admin/songs/${id}`, { method: "PATCH", body: JSON.stringify(input) }),
  delete: (id: string) => apiRequest<void>(`/admin/songs/${id}`, { method: "DELETE" }),
  createTag: (name: string) => apiRequest<ApiEnvelope<Tag>>("/admin/tags", { method: "POST", body: JSON.stringify({ name }) }),
  updateTag: (id: string, name: string) => apiRequest<ApiEnvelope<Tag>>(`/admin/tags/${id}`, { method: "PATCH", body: JSON.stringify({ name }) }),
  deleteTag: (id: string) => apiRequest<void>(`/admin/tags/${id}`, { method: "DELETE" }),
  adminDashboard: () => apiRequest<ApiEnvelope<{ totalSongs: number; totalTags: number; recentlyAdded: Song[] }>>("/admin/dashboard")
};

export const songKeys = {
  all: ["songs"] as const,
  catalog: (filters: SearchFilters) => ["songs", "catalog", filters] as const,
  detail: (id: string) => ["songs", "detail", id] as const,
  library: (filters: SearchFilters) => ["library", filters] as const,
  tags: ["tags"] as const,
  adminDashboard: ["admin", "dashboard"] as const
};
