import type { Request, Response } from "express";
import { AppError } from "../utils/app-error.js";
import { sendData } from "../utils/response.js";

export async function getMe(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError(401, "UNAUTHORIZED", "Authentication required");
  sendData(res, req.auth.user);
}
