import type { LibrarySongDto, SongDetailDto, SongDto, TagDto } from "../types/songs.js";

export function mapTag(value: unknown): TagDto {
  const row = value as Record<string, unknown>;
  return { id: String(row.id), name: String(row.name) };
}

function normalizeTags(value: unknown): TagDto[] {
  if (!Array.isArray(value)) return [];
  return value.map((entry) => {
    const link = entry as Record<string, unknown>;
    return mapTag(link.tags ?? link.tag ?? link);
  });
}

export function mapSong(value: unknown): SongDto {
  const row = value as Record<string, unknown>;
  return {
    id: String(row.id ?? row.song_id),
    title: String(row.title),
    artist: String(row.artist),
    genre: row.genre === null || row.genre === undefined ? null : String(row.genre),
    language: row.language === null || row.language === undefined ? null : String(row.language),
    defaultKey: row.default_key === null || row.default_key === undefined ? null : String(row.default_key),
    difficulty: row.difficulty === null || row.difficulty === undefined ? null : String(row.difficulty),
    youtubeUrl: row.youtube_url === null || row.youtube_url === undefined ? null : String(row.youtube_url),
    youtubeVideoId: row.youtube_video_id === null || row.youtube_video_id === undefined ? null : String(row.youtube_video_id),
    hasSyncedLyrics: Boolean(row.has_synced_lyrics),
    createdAt: String(row.created_at ?? row.added_at ?? ""),
    updatedAt: String(row.updated_at ?? ""),
    tags: normalizeTags(row.tags ?? row.song_tags),
    ...(row.in_library !== undefined ? { inLibrary: Boolean(row.in_library) } : {})
  };
}

export function mapSongDetail(value: unknown): SongDetailDto {
  const row = value as Record<string, unknown>;
  return {
    ...mapSong(row),
    lyricsLrc: row.lyrics_lrc === null || row.lyrics_lrc === undefined ? null : String(row.lyrics_lrc),
    lyricsOffsetMs: Number(row.lyrics_offset_ms ?? 0)
  };
}

export function mapLibrarySong(value: unknown): LibrarySongDto {
  const row = value as Record<string, unknown>;
  const song = mapSong(row);
  return {
    ...song,
    id: String(row.song_id),
    userSongId: String(row.user_song_id ?? row.id),
    favorite: Boolean(row.favorite),
    preferredKey: row.preferred_key === null || row.preferred_key === undefined ? null : String(row.preferred_key),
    personalNote: row.personal_note === null || row.personal_note === undefined ? null : String(row.personal_note),
    timesSung: Number(row.times_sung ?? 0),
    lastSungAt: row.last_sung_at === null || row.last_sung_at === undefined ? null : String(row.last_sung_at),
    addedAt: String(row.added_at ?? "")
  };
}
