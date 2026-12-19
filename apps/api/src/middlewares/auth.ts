import type { NextFunction, Request, RequestHandler, Response } from "express";
import { createUserClient, getAuthClient } from "../config/supabase.js";
import type { AppRole } from "../types/auth.js";
import { AppError } from "../utils/app-error.js";

function bearerToken(req: Request): string | null {
  const header = req.get("authorization");
  if (!header) return null;
  const [scheme, token, extra] = header.trim().split(/\s+/);
  return scheme?.toLowerCase() === "bearer" && token && !extra ? token : null;
}

export const requireAuth: RequestHandler = async (req, _res, next) => {
  try {
    const accessToken = bearerToken(req);
    if (!accessToken) {
      throw new AppError(401, "UNAUTHORIZED", "Authentication required");
    }

    const { data, error } = await getAuthClient().auth.getUser(accessToken);
    if (error || !data.user) {
      throw new AppError(401, "UNAUTHORIZED", "Invalid or expired session");
    }

    const db = createUserClient(accessToken);
    const profileResult = await db
      .from("profiles")
      .select("id,email,display_name,role")
      .eq("id", data.user.id)
      .single();

    if (profileResult.error || !profileResult.data) {
      throw new AppError(403, "PROFILE_NOT_FOUND", "Application profile is unavailable");
    }

    const profile = profileResult.data as {
      id: string;
      email: string | null;
      display_name: string | null;
      role: AppRole;
    };

    req.auth = {
      accessToken,
      db,
      user: {
        id: profile.id,
        email: profile.email,
        displayName: profile.display_name,
        role: profile.role,
        isAnonymous: Boolean(data.user.is_anonymous)
      }
    };
    next();
  } catch (error) {
    next(error);
  }
};

export function requireRole(role: AppRole): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) {
      next(new AppError(401, "UNAUTHORIZED", "Authentication required"));
      return;
    }
    if (req.auth.user.role !== role) {
      next(new AppError(403, "FORBIDDEN", "You do not have permission to perform this action"));
      return;
    }
    next();
  };
}
