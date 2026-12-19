import { LibraryRepository } from "../repositories/library-repository.js";
import { SongRepository } from "../repositories/song-repository.js";
import type { LibrarySearchInput } from "../types/songs.js";
import { AppError } from "../utils/app-error.js";

interface PersonalUpdate {
  favorite?: boolean;
  preferredKey?: string | null;
  personalNote?: string | null;
}

export class LibraryService {
  constructor(
    private readonly library: LibraryRepository,
    private readonly songs: SongRepository
  ) {}

  search(input: LibrarySearchInput) {
    return this.library.search(input);
  }

  async add(songId: string) {
    const song = await this.songs.findById(songId);
    if (!song) throw new AppError(404, "SONG_NOT_FOUND", "Song not found");
    return this.library.add(songId);
  }

  async update(songId: string, input: PersonalUpdate) {
    const row = await this.library.update(songId, input);
    if (!row) throw new AppError(404, "LIBRARY_SONG_NOT_FOUND", "Song is not in your library");
    return row;
  }

  async remove(songId: string) {
    const removed = await this.library.remove(songId);
    if (!removed) throw new AppError(404, "LIBRARY_SONG_NOT_FOUND", "Song is not in your library");
  }

  markSung(songId: string) {
    return this.library.markSung(songId);
  }
}
