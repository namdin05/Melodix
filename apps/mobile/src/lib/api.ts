import { createApiClient, type MelodixApi } from "@melodix/shared/api-client";
import { config, isMock } from "./config";
import { mockBackend } from "./mock";
import { getSupabase } from "./supabase";

/** In mock mode the demo backend answers on the device; otherwise calls go to the Express API. */
export const api: MelodixApi = isMock
  ? mockBackend().api
  : createApiClient({
      baseUrl: `${config.webUrl}/api`,
      getAccessToken: async () => (await getSupabase().auth.getSession()).data.session?.access_token
    });

/** Extracts a room code from a scanned QR (https://…/join/ABC234) or typed text. */
export function parseRoomCode(input: string): string | null {
  const fromUrl = /\/join\/([A-Za-z0-9]{6})(?:[/?#]|$)/.exec(input)?.[1];
  const code = (fromUrl ?? input.trim()).toUpperCase();
  return /^[A-HJ-NP-Z2-9]{6}$/.test(code) ? code : null;
}
