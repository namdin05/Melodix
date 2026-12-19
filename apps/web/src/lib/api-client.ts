import { ApiError, createApiClient, searchString, type MelodixApi } from "@melodix/shared/api-client";
import { isMock } from "./config";
import { mockBackend } from "./mock-backend";
import { getSupabase } from "./supabase";

export { ApiError, searchString };

const API_URL = import.meta.env.VITE_API_URL ?? "/api";

async function supabaseAccessToken() {
  const { data } = await (await getSupabase()).auth.getSession();
  return data.session?.access_token;
}

/** In mock mode the demo backend answers in the browser; otherwise calls go to the Express API. */
export const api: MelodixApi = isMock
  ? mockBackend().api
  : createApiClient({ baseUrl: API_URL, getAccessToken: supabaseAccessToken });

/** Low-level request with an explicit token (used while a session is being established). */
export async function apiRequest<T>(path: string, options: RequestInit = {}, accessToken?: string): Promise<T> {
  if (!accessToken) return api.request<T>(path, options);
  return createApiClient({ baseUrl: API_URL, getAccessToken: async () => accessToken }).request<T>(path, options);
}
