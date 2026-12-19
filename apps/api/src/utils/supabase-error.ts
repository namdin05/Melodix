import type { PostgrestError } from "@supabase/supabase-js";
import { AppError } from "./app-error.js";

export function throwDatabaseError(error: PostgrestError | null, fallback = "Database operation failed"): void {
  if (!error) return;
  if (error.code === "23505") {
    throw new AppError(409, "CONFLICT", "Resource already exists");
  }
  // Raised deliberately by the karaoke RPCs; their messages are safe to show.
  if (error.code === "42501") {
    throw new AppError(403, "FORBIDDEN", error.message || "You do not have permission to perform this action");
  }
  if (error.code === "P0002") {
    throw new AppError(404, "NOT_FOUND", error.message || "Resource not found");
  }
  if (error.code === "P0001") {
    throw new AppError(409, "CONFLICT", error.message || "Request conflicts with the current state");
  }
  if (error.code === "PGRST116") {
    throw new AppError(404, "NOT_FOUND", "Resource not found");
  }
  throw new AppError(500, "DATABASE_ERROR", fallback);
}
