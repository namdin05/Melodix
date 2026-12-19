import type { SupabaseClient } from "@supabase/supabase-js";

let client: Promise<SupabaseClient> | undefined;

/**
 * The Supabase client, created on first use. Loading it lazily keeps mock mode free of the
 * Supabase bundle and of the VITE_SUPABASE_* variables.
 */
export function getSupabase(): Promise<SupabaseClient> {
  client ??= import("@supabase/supabase-js").then(({ createClient }) => {
    const url = import.meta.env.VITE_SUPABASE_URL;
    const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !publishableKey) {
      throw new Error("VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY are required when VITE_DATA_SOURCE=supabase");
    }
    return createClient(url, publishableKey);
  });
  return client;
}
