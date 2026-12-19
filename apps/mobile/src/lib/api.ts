import { createApiClient } from "@melodix/shared/api-client";
import { config } from "./config";
import { supabase } from "./supabase";

export const api = createApiClient({
  baseUrl: `${config.webUrl}/api`,
  getAccessToken: async () => (await supabase.auth.getSession()).data.session?.access_token
});

/** Extracts a room code from a scanned QR (https://…/join/ABC234) or typed text. */
export function parseRoomCode(input: string): string | null {
  const fromUrl = /\/join\/([A-Za-z0-9]{6})(?:[/?#]|$)/.exec(input)?.[1];
  const code = (fromUrl ?? input.trim()).toUpperCase();
  return /^[A-HJ-NP-Z2-9]{6}$/.test(code) ? code : null;
}
