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
  createdAt: string;
  updatedAt: string;
  tags: Tag[];
  inLibrary?: boolean;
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
  tagIds: string[];
}

export const GENRES = ["Pop", "Ballad", "Rock", "R&B", "Rap", "Indie"];
export const LANGUAGES = ["Vietnamese", "English", "Korean", "Chinese", "Japanese", "Other"];
export const DIFFICULTIES = ["easy", "medium", "hard"];
export const SONG_KEYS = ["Original", "Male", "Female", "-1", "-2", "+1", "+2"];
