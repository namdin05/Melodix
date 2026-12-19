import type { SupabaseClient } from "@supabase/supabase-js";
import type { PageMeta, SongDetailDto, SongDto, SongSearchInput, SongWriteInput } from "../types/songs.js";
import { AppError } from "../utils/app-error.js";
import { throwDatabaseError } from "../utils/supabase-error.js";
import { mapSong, mapSongDetail } from "./mappers.js";

const DETAIL_COLUMNS = "id,title,artist,genre,language,default_key,difficulty,youtube_url,youtube_video_id,has_synced_lyrics,lyrics_lrc,lyrics_offset_ms,created_at,updated_at,song_tags(tags(id,name))";

export class SongRepository {
  constructor(private readonly db: SupabaseClient) {}

  async search(input: SongSearchInput): Promise<{ data: SongDto[]; meta: PageMeta }> {
    const result = await this.db.rpc("search_catalog_songs", {
      p_query: input.q ?? null,
      p_genres: input.genres ?? null,
      p_languages: input.languages ?? null,
      p_difficulties: input.difficulties ?? null,
      p_tags: input.tags ?? null,
      p_sort: input.sort,
      p_page: input.page,
      p_limit: input.limit,
      p_playable: input.playable ?? null
    });
    throwDatabaseError(result.error, "Unable to search songs");
    const rows = (result.data ?? []) as Array<Record<string, unknown>>;
    const total = Number(rows[0]?.total_count ?? 0);
    return {
      data: rows.map(mapSong),
      meta: {
        page: input.page,
        limit: input.limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / input.limit)
      }
    };
  }

  async findById(id: string): Promise<SongDetailDto | null> {
    const result = await this.db
      .from("songs")
      .select(DETAIL_COLUMNS)
      .eq("id", id)
      .maybeSingle();
    throwDatabaseError(result.error, "Unable to load song");
    return result.data ? mapSongDetail(result.data) : null;
  }

  async create(input: SongWriteInput): Promise<SongDetailDto> {
    const result = await this.db
      .from("songs")
      .insert(this.toDatabaseWrite(input))
      .select("id")
      .single();
    throwDatabaseError(result.error, "Unable to create song");
    const id = String((result.data as { id: string | number }).id);
    try {
      await this.syncTags(id, input.tagIds ?? []);
    } catch (error) {
      await this.db.from("songs").delete().eq("id", id);
      throw error;
    }
    const song = await this.findById(id);
    if (!song) throw new AppError(500, "DATABASE_ERROR", "Created song could not be loaded");
    return song;
  }

  async update(id: string, input: Partial<SongWriteInput>): Promise<SongDetailDto | null> {
    const current = await this.findById(id);
    if (!current) return null;

    const databaseWrite = this.toDatabaseWrite(input);
    if (Object.keys(databaseWrite).length > 0) {
      const result = await this.db.from("songs").update(databaseWrite).eq("id", id).select("id").maybeSingle();
      throwDatabaseError(result.error, "Unable to update song");
      if (!result.data) return null;
    }
    if (input.tagIds !== undefined) await this.syncTags(id, input.tagIds);
    return this.findById(id);
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.db.from("songs").delete().eq("id", id).select("id").maybeSingle();
    throwDatabaseError(result.error, "Unable to delete song");
    return Boolean(result.data);
  }

  private toDatabaseWrite(input: Partial<SongWriteInput>): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    if (input.title !== undefined) result.title = input.title;
    if (input.artist !== undefined) result.artist = input.artist;
    if (input.genre !== undefined) result.genre = input.genre;
    if (input.language !== undefined) result.language = input.language;
    if (input.defaultKey !== undefined) result.default_key = input.defaultKey;
    if (input.difficulty !== undefined) result.difficulty = input.difficulty;
    if (input.youtubeUrl !== undefined) result.youtube_url = input.youtubeUrl;
    if (input.lyricsLrc !== undefined) result.lyrics_lrc = input.lyricsLrc;
    if (input.lyricsOffsetMs !== undefined) result.lyrics_offset_ms = input.lyricsOffsetMs;
    return result;
  }

  private async syncTags(songId: string, tagIds: string[]): Promise<void> {
    const uniqueIds = [...new Set(tagIds)];
    if (uniqueIds.length > 0) {
      const tagsResult = await this.db.from("tags").select("id").in("id", uniqueIds);
      throwDatabaseError(tagsResult.error, "Unable to validate tags");
      if ((tagsResult.data?.length ?? 0) !== uniqueIds.length) {
        throw new AppError(400, "TAG_NOT_FOUND", "One or more tags do not exist");
      }
    }

    const deleteResult = await this.db.from("song_tags").delete().eq("song_id", songId);
    throwDatabaseError(deleteResult.error, "Unable to update song tags");
    if (uniqueIds.length === 0) return;

    const insertResult = await this.db.from("song_tags").insert(
      uniqueIds.map((tagId) => ({ song_id: songId, tag_id: tagId }))
    );
    throwDatabaseError(insertResult.error, "Unable to update song tags");
  }
}
