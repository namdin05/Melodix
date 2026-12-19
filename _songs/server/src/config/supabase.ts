import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getEnv } from "./env.js";

let authClient: SupabaseClient | undefined;

const authOptions = {
  persistSession: false,
  autoRefreshToken: false,
  detectSessionInUrl: false
} as const;

export function getAuthClient(): SupabaseClient {
  const env = getEnv();
  authClient ??= createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    auth: authOptions
  });
  return authClient;
}

export function createUserClient(accessToken: string): SupabaseClient {
  const env = getEnv();
  return createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    auth: authOptions,
    global: {
      headers: { Authorization: `Bearer ${accessToken}` }
    }
  });
}
