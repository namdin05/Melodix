import type { Request, Response } from "express";
import { RoomRepository } from "../repositories/room-repository.js";
import { RoomService } from "../services/room-service.js";
import { AppError } from "../utils/app-error.js";
import { sendData } from "../utils/response.js";

function service(req: Request): RoomService {
  if (!req.auth) throw new AppError(401, "UNAUTHORIZED", "Authentication required");
  return new RoomService(new RoomRepository(req.auth.db), req.auth.user.id);
}
const body = <T>(req: Request) => req.validated?.body as T;
const params = <T>(req: Request) => req.validated?.params as T;

export async function createRoom(req: Request, res: Response): Promise<void> {
  const { name, displayName } = body<{ name: string; displayName: string }>(req);
  sendData(res, await service(req).create(name, displayName), 201);
}

export async function joinRoom(req: Request, res: Response): Promise<void> {
  const { code, displayName } = body<{ code: string; displayName: string }>(req);
  sendData(res, await service(req).join(code, displayName));
}

export async function listMyRooms(req: Request, res: Response): Promise<void> {
  sendData(res, await service(req).mine());
}

export async function getRoom(req: Request, res: Response): Promise<void> {
  sendData(res, await service(req).state(params<{ code: string }>(req).code));
}

export async function closeRoom(req: Request, res: Response): Promise<void> {
  sendData(res, await service(req).close(params<{ roomId: string }>(req).roomId));
}

export async function enqueue(req: Request, res: Response): Promise<void> {
  const { songId, singerName } = body<{ songId: string; singerName?: string }>(req);
  sendData(res, await service(req).enqueue(params<{ roomId: string }>(req).roomId, songId, singerName), 201);
}

export async function moveQueueItem(req: Request, res: Response): Promise<void> {
  const { roomId, itemId } = params<{ roomId: string; itemId: string }>(req);
  sendData(res, await service(req).move(roomId, itemId, body<{ position: number }>(req).position));
}

export async function removeQueueItem(req: Request, res: Response): Promise<void> {
  const { roomId, itemId } = params<{ roomId: string; itemId: string }>(req);
  await service(req).remove(roomId, itemId);
  res.status(204).send();
}

export async function advanceQueue(req: Request, res: Response): Promise<void> {
  const { fromItemId, skip } = body<{ fromItemId?: string | null; skip?: boolean }>(req);
  sendData(res, await service(req).advance(params<{ roomId: string }>(req).roomId, fromItemId ?? null, skip ?? false));
}
