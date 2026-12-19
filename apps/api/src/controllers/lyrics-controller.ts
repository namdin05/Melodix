import type { Request, Response } from "express";
import { lookupLyrics } from "../services/lyrics-service.js";
import { sendData } from "../utils/response.js";

export async function lookupLyricsHandler(req: Request, res: Response): Promise<void> {
  const query = req.validated?.query as { title: string; artist: string; duration?: number };
  sendData(res, await lookupLyrics(query));
}
