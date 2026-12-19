import type { Request, Response } from "express";
import { TagRepository } from "../repositories/tag-repository.js";
import { TagService } from "../services/tag-service.js";
import { AppError } from "../utils/app-error.js";
import { sendData } from "../utils/response.js";

function service(req: Request): TagService {
  if (!req.auth) throw new AppError(401, "UNAUTHORIZED", "Authentication required");
  return new TagService(new TagRepository(req.auth.db));
}

export async function listTags(req: Request, res: Response): Promise<void> {
  sendData(res, await service(req).list());
}

export async function createTag(req: Request, res: Response): Promise<void> {
  const { name } = req.validated?.body as { name: string };
  sendData(res, await service(req).create(name), 201);
}

export async function updateTag(req: Request, res: Response): Promise<void> {
  const { id } = req.validated?.params as { id: string };
  const { name } = req.validated?.body as { name: string };
  sendData(res, await service(req).update(id, name));
}

export async function deleteTag(req: Request, res: Response): Promise<void> {
  const { id } = req.validated?.params as { id: string };
  await service(req).delete(id);
  res.status(204).send();
}
