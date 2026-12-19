import { ApiError, createApiClient, searchString } from "@melodix/shared/api-client";
import { supabase } from "./supabase";

export { ApiError, searchString };

const API_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? "/api";

export const api = createApiClient({
  baseUrl: API_URL,
  getAccessToken: async () => (await supabase.auth.getSession()).data.session?.access_token
});

/** Low-level request with an explicit token (used while a session is being established). */
export async function apiRequest<T>(path: string, options: RequestInit = {}, accessToken?: string): Promise<T> {
  if (!accessToken) return api.request<T>(path, options);
  return createApiClient({ baseUrl: API_URL, getAccessToken: async () => accessToken }).request<T>(path, options);
}
