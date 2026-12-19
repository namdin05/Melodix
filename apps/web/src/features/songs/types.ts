export type { LibrarySong, SearchFilters, Song, SongDetail, SongWrite, Tag } from "@melodix/shared/types";
import { DIFFICULTIES as D, GENRES as G, LANGUAGES as L, SONG_KEYS as K } from "@melodix/shared/types";

// Mutable copies for UI components that expect string[].
export const GENRES: string[] = [...G];
export const LANGUAGES: string[] = [...L];
export const DIFFICULTIES: string[] = [...D];
export const SONG_KEYS: string[] = [...K];
