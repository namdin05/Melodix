import type { SupabaseClient } from "@supabase/supabase-js";
import type { LibrarySearchInput, LibrarySongDto, PageMeta } from "../types/songs.js";
import { AppError } from "../utils/app-error.js";
import { throwDatabaseError } from "../utils/supabase-error.js";
import { mapLibrarySong } from "./mappers.js";

interface PersonalUpdate {
  favorite?: boolean;
  preferredKey?: string | null;
  personalNote?: string | null;
}

export class LibraryRepository {
  constructor(
    private readonly db: SupabaseClient,
    private readonly userId: string
  ) {}

  async search(input: LibrarySearchInput): Promise<{ data: LibrarySongDto[]; meta: PageMeta }> {
    const result = await this.db.rpc("search_library_songs", {
      p_query: input.q ?? null,
      p_genres: input.genres ?? null,
      p_languages: input.languages ?? null,
      p_difficulties: input.difficulties ?? null,
      p_keys: input.keys ?? null,
      p_tags: input.tags ?? null,
      p_favorite: input.favorite ?? null,
      p_sort: input.sort,
      p_page: input.page,
      p_limit: input.limit,
      p_playable: input.playable ?? null
    });
    throwDatabaseError(result.error, "Unable to search your library");
    const rows = (result.data ?? []) as Array<Record<string, unknown>>;
    const total = Number(rows[0]?.total_count ?? 0);
    return {
      data: rows.map(mapLibrarySong),
      meta: {
        page: input.page,
        limit: input.limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / input.limit)
      }
    };
  }

  async add(songId: string): Promise<Record<string, unknown>> {
    const result = await this.db
      .from("user_songs")
      .insert({ user_id: this.userId, song_id: songId })
      .select("id,song_id,favorite,preferred_key,personal_note,times_sung,last_sung_at,added_at,updated_at")
      .single();
    if (result.error?.code === "23505") {
      throw new AppError(409, "SONG_ALREADY_IN_LIBRARY", "Song is already in your library");
    }
    throwDatabaseError(result.error, "Unable to add song to your library");
    return result.data as Record<string, unknown>;
  }

  async update(songId: string, input: PersonalUpdate): Promise<Record<string, unknown> | null> {
    const write: Record<string, unknown> = {};
    if (input.favorite !== undefined) write.favorite = input.favorite;
    if (input.preferredKey !== undefined) write.preferred_key = input.preferredKey;
    if (input.personalNote !== undefined) write.personal_note = input.personalNote;
    const result = await this.db
      .from("user_songs")
      .update(write)
      .eq("user_id", this.userId)
      .eq("song_id", songId)
      .select("id,song_id,favorite,preferred_key,personal_note,times_sung,last_sung_at,added_at,updated_at")
      .maybeSingle();
    throwDatabaseError(result.error, "Unable to update your library song");
    return result.data as Record<string, unknown> | null;
  }

  async remove(songId: string): Promise<boolean> {
    const result = await this.db
      .from("user_songs")
      .delete()
      .eq("user_id", this.userId)
      .eq("song_id", songId)
      .select("id")
      .maybeSingle();
    throwDatabaseError(result.error, "Unable to remove song from your library");
    return Boolean(result.data);
  }

  async markSung(songId: string): Promise<Record<string, unknown>> {
    const result = await this.db.rpc("mark_library_song_as_sung", { p_song_id: songId });
    if (result.error?.code === "P0002") {
      throw new AppError(404, "LIBRARY_SONG_NOT_FOUND", "Song is not in your library");
    }
    throwDatabaseError(result.error, "Unable to mark song as sung");
    return result.data as Record<string, unknown>;
  }
}
