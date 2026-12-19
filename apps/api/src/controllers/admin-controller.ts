import type { Request, Response } from "express";
import { AdminRepository } from "../repositories/admin-repository.js";
import { AppError } from "../utils/app-error.js";
import { sendData } from "../utils/response.js";

export async function getAdminDashboard(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError(401, "UNAUTHORIZED", "Authentication required");
  sendData(res, await new AdminRepository(req.auth.db).dashboard());
}
