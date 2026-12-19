import type { Request, Response } from "express";
import { PerformanceRepository } from "../repositories/performance-repository.js";
import type { PerformanceCreateInput } from "../types/karaoke.js";
import { AppError } from "../utils/app-error.js";
import { sendData, sendPage } from "../utils/response.js";

const DOWNLOAD_TTL_SECONDS = 3600;

function repository(req: Request): PerformanceRepository {
  if (!req.auth) throw new AppError(401, "UNAUTHORIZED", "Authentication required");
  return new PerformanceRepository(req.auth.db, req.auth.user.id);
}

async function load(req: Request) {
  const { id } = req.validated?.params as { id: string };
  const performance = await repository(req).find(id);
  if (!performance) throw new AppError(404, "PERFORMANCE_NOT_FOUND", "Performance not found");
  return performance;
}

export async function createPerformance(req: Request, res: Response): Promise<void> {
  const repo = repository(req);
  const performance = await repo.create(req.validated?.body as PerformanceCreateInput);
  const upload = performance.recordingPath ? await repo.signedUpload(performance.recordingPath) : null;
  sendData(res, { performance, upload }, 201);
}

export async function listPerformances(req: Request, res: Response): Promise<void> {
  const { page, limit } = req.validated?.query as { page: number; limit: number };
  const result = await repository(req).list(page, limit);
  sendPage(res, result.data, result.meta);
}

export async function getRecordingUrl(req: Request, res: Response): Promise<void> {
  const performance = await load(req);
  const url = performance.recordingPath ? await repository(req).signedDownload(performance.recordingPath, DOWNLOAD_TTL_SECONDS) : null;
  if (!url) throw new AppError(404, "RECORDING_NOT_FOUND", "This performance has no recording");
  sendData(res, { url, expiresIn: DOWNLOAD_TTL_SECONDS });
}

export async function deletePerformance(req: Request, res: Response): Promise<void> {
  await repository(req).delete(await load(req));
  res.status(204).send();
}
