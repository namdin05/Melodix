import type { Response } from "express";
import type { PageMeta } from "../types/songs.js";

export function sendData<T>(res: Response, data: T, status = 200): void {
  res.status(status).json({ data });
}

export function sendPage<T>(res: Response, data: T[], meta: PageMeta): void {
  res.json({ data, meta });
}
