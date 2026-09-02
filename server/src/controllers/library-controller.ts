import type { Request, Response } from "express";
import { LibraryRepository } from "../repositories/library-repository.js";
import { SongRepository } from "../repositories/song-repository.js";
import { LibraryService } from "../services/library-service.js";
import type { LibrarySearchInput } from "../types/songs.js";
import { AppError } from "../utils/app-error.js";
import { sendData, sendPage } from "../utils/response.js";

function service(req: Request): LibraryService {
  if (!req.auth) throw new AppError(401, "UNAUTHORIZED", "Authentication required");
  return new LibraryService(
    new LibraryRepository(req.auth.db, req.auth.user.id),
    new SongRepository(req.auth.db)
  );
}

function personalResponse(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    songId: String(row.song_id),
    favorite: Boolean(row.favorite),
    preferredKey: row.preferred_key ?? null,
    personalNote: row.personal_note ?? null,
    timesSung: Number(row.times_sung ?? 0),
    lastSungAt: row.last_sung_at ?? null,
    addedAt: row.added_at,
    updatedAt: row.updated_at
  };
}

export async function searchLibrary(req: Request, res: Response): Promise<void> {
  const result = await service(req).search(req.validated?.query as LibrarySearchInput);
  sendPage(res, result.data, result.meta);
}

export async function addToLibrary(req: Request, res: Response): Promise<void> {
  const { songId } = req.validated?.params as { songId: string };
  sendData(res, personalResponse(await service(req).add(songId)), 201);
}

export async function updateLibrarySong(req: Request, res: Response): Promise<void> {
  const { songId } = req.validated?.params as { songId: string };
  const body = req.validated?.body as {
    favorite?: boolean;
    preferredKey?: string | null;
    personalNote?: string | null;
  };
  sendData(res, personalResponse(await service(req).update(songId, body)));
}

export async function removeFromLibrary(req: Request, res: Response): Promise<void> {
  const { songId } = req.validated?.params as { songId: string };
  await service(req).remove(songId);
  res.status(204).send();
}

export async function markAsSung(req: Request, res: Response): Promise<void> {
  const { songId } = req.validated?.params as { songId: string };
  sendData(res, personalResponse(await service(req).markSung(songId)));
}
