import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { AppState, Platform } from "react-native";
import { supabaseConfig } from "./config";
import { storage } from "./storage";

let client: SupabaseClient | undefined;

/** The Supabase client, created on first use so mock mode needs no Supabase settings. */
export function getSupabase(): SupabaseClient {
  if (client) return client;
  const { url, publishableKey } = supabaseConfig();
  // Session persisted with expo-sqlite's localStorage, as in the Expo + Supabase guide.
  const supabase = createClient(url, publishableKey, {
    auth: { storage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false }
  });
  // Refresh tokens only while the app is in the foreground.
  if (Platform.OS !== "web") {
    AppState.addEventListener("change", (state) => {
      if (state === "active") void supabase.auth.startAutoRefresh();
      else void supabase.auth.stopAutoRefresh();
    });
  }
  client = supabase;
  return supabase;
}
