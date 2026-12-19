import type { SupabaseClient } from "@supabase/supabase-js";

export type AppRole = "user" | "admin";

export interface RequestUser {
  id: string;
  email: string | null;
  displayName: string | null;
  role: AppRole;
  isAnonymous: boolean;
}

export interface AuthContext {
  user: RequestUser;
  accessToken: string;
  db: SupabaseClient;
}
