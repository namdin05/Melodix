/**
 * Where the app gets its data.
 * - "mock" (the default) runs entirely in the browser on demo data, so the UI can be built
 *   before the database is connected. Nothing is sent to a server.
 * - "supabase" uses the Express API with Supabase Auth, Realtime and Storage, and needs the
 *   VITE_SUPABASE_* variables.
 */
export const DATA_SOURCE: "mock" | "supabase" = import.meta.env.VITE_DATA_SOURCE === "supabase" ? "supabase" : "mock";
export const isMock = DATA_SOURCE === "mock";

/**
 * Static builds (`vite build --mode static`) keep the route in the URL hash (#/room/ABC234),
 * so they work on hosts that cannot send every path to index.html.
 */
export const hashRouting = import.meta.env.MODE === "static";

/** Absolute link to a route of this app, for QR codes and invite links. */
export function appUrl(path: string): string {
  const { origin, pathname } = window.location;
  return hashRouting ? `${origin}${pathname}#${path}` : `${origin}${path}`;
}
