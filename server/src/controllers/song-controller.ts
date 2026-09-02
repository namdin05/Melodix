import type { Request, Response } from "express";
import { SongRepository } from "../repositories/song-repository.js";
import { SongService } from "../services/song-service.js";
import type { SongSearchInput, SongWriteInput } from "../types/songs.js";
import { AppError } from "../utils/app-error.js";
import { sendData, sendPage } from "../utils/response.js";

function service(req: Request): SongService {
  if (!req.auth) throw new AppError(401, "UNAUTHORIZED", "Authentication required");
  return new SongService(new SongRepository(req.auth.db));
}

export async function searchSongs(req: Request, res: Response): Promise<void> {
  const result = await service(req).search(req.validated?.query as SongSearchInput);
  sendPage(res, result.data, result.meta);
}

export async function getSong(req: Request, res: Response): Promise<void> {
  const { id } = req.validated?.params as { id: string };
  sendData(res, await service(req).get(id));
}

export async function createSong(req: Request, res: Response): Promise<void> {
  sendData(res, await service(req).create(req.validated?.body as SongWriteInput), 201);
}

export async function updateSong(req: Request, res: Response): Promise<void> {
  const { id } = req.validated?.params as { id: string };
  sendData(res, await service(req).update(id, req.validated?.body as Partial<SongWriteInput>));
}

export async function deleteSong(req: Request, res: Response): Promise<void> {
  const { id } = req.validated?.params as { id: string };
  await service(req).delete(id);
  res.status(204).send();
}
