export interface TagDto {
  id: string;
  name: string;
}

export interface SongDto {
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
  tags: TagDto[];
  inLibrary?: boolean;
}

export interface LibrarySongDto extends SongDto {
  userSongId: string;
  favorite: boolean;
  preferredKey: string | null;
  personalNote: string | null;
  timesSung: number;
  lastSungAt: string | null;
  addedAt: string;
}

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface SongSearchInput {
  q?: string;
  genres?: string[];
  languages?: string[];
  difficulties?: string[];
  tags?: string[];
  sort: string;
  page: number;
  limit: number;
}

export interface LibrarySearchInput extends SongSearchInput {
  keys?: string[];
  favorite?: boolean;
}

export interface SongWriteInput {
  title: string;
  artist: string;
  genre?: string | null;
  language?: string | null;
  defaultKey?: string | null;
  difficulty?: string | null;
  youtubeUrl?: string | null;
  tagIds?: string[];
}
