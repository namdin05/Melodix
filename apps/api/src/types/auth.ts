import type { SupabaseClient } from "@supabase/supabase-js";

export type AppRole = "user" | "admin";

export interface RequestUser {
  id: string;
  email: string;
  displayName: string | null;
  role: AppRole;
}

export interface AuthContext {
  user: RequestUser;
  accessToken: string;
  db: SupabaseClient;
}
