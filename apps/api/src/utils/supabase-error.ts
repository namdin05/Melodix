import type { PostgrestError } from "@supabase/supabase-js";
import { AppError } from "./app-error.js";

export function throwDatabaseError(error: PostgrestError | null, fallback = "Database operation failed"): void {
  if (!error) return;
  if (error.code === "23505") {
    throw new AppError(409, "CONFLICT", "Resource already exists");
  }
  if (error.code === "PGRST116") {
    throw new AppError(404, "NOT_FOUND", "Resource not found");
  }
  throw new AppError(500, "DATABASE_ERROR", fallback);
}
