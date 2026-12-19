import { SongRepository } from "../repositories/song-repository.js";
import type { SongSearchInput, SongWriteInput } from "../types/songs.js";
import { AppError } from "../utils/app-error.js";

export class SongService {
  constructor(private readonly repository: SongRepository) {}

  search(input: SongSearchInput) {
    return this.repository.search(input);
  }

  async get(id: string) {
    const song = await this.repository.findById(id);
    if (!song) throw new AppError(404, "SONG_NOT_FOUND", "Song not found");
    return song;
  }

  create(input: SongWriteInput) {
    return this.repository.create(input);
  }

  async update(id: string, input: Partial<SongWriteInput>) {
    const song = await this.repository.update(id, input);
    if (!song) throw new AppError(404, "SONG_NOT_FOUND", "Song not found");
    return song;
  }

  async delete(id: string) {
    const deleted = await this.repository.delete(id);
    if (!deleted) throw new AppError(404, "SONG_NOT_FOUND", "Song not found");
  }
}
