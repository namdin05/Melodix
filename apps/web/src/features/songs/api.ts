import { queryKeys } from "@melodix/shared/api-client";
import type { SearchFilters, SongWrite } from "@melodix/shared/types";
import { api } from "@/lib/api-client";

/** Thin aliases kept for the existing pages; new code can use `api` directly. */
export const songApi = {
  catalog: api.songs.catalog,
  detail: api.songs.detail,
  tags: api.songs.tags,
  library: api.library.list,
  add: api.library.add,
  remove: api.library.remove,
  updatePersonal: api.library.update,
  markSung: api.library.markSung,
  create: (input: SongWrite) => api.admin.createSong(input),
  update: (id: string, input: Partial<SongWrite>) => api.admin.updateSong(id, input),
  delete: api.admin.deleteSong,
  createTag: api.admin.createTag,
  updateTag: api.admin.updateTag,
  deleteTag: api.admin.deleteTag,
  adminDashboard: api.admin.dashboard
};

export const songKeys = {
  all: queryKeys.songs,
  catalog: (filters: SearchFilters) => queryKeys.catalog(filters),
  detail: queryKeys.song,
  library: queryKeys.library,
  tags: queryKeys.tags,
  adminDashboard: queryKeys.adminDashboard
};
