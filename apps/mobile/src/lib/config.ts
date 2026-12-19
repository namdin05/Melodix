// EXPO_PUBLIC_* values are inlined at build time, so they must be referenced literally.

/**
 * Where the app gets its data. "mock" (the default) keeps demo data on the device so the UI
 * can be built before the database is connected; "supabase" uses the Express API and Supabase.
 */
export const isMock = process.env.EXPO_PUBLIC_DATA_SOURCE !== "supabase";

const required = (name: string, value: string | undefined) => {
  if (!value) throw new Error(`${name} is missing. Copy apps/mobile/.env.example to apps/mobile/.env.local.`);
  return value;
};

// A reserved example domain stands in for the web app until one is deployed (mock mode only).
const PLACEHOLDER_WEB_URL = "https://melodix.example";

export const config = {
  /** Web origin: serves /api, hosts the /join links in QR codes and is the YouTube player's referrer. */
  webUrl: (process.env.EXPO_PUBLIC_WEB_URL || (isMock ? PLACEHOLDER_WEB_URL : required("EXPO_PUBLIC_WEB_URL", undefined))).replace(/\/$/, "")
};

/** Supabase settings, read only when the app runs on Supabase. */
export function supabaseConfig() {
  return {
    url: required("EXPO_PUBLIC_SUPABASE_URL", process.env.EXPO_PUBLIC_SUPABASE_URL),
    publishableKey: required("EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY", process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
  };
}
