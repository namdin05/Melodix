/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "mock" (default): demo data in the browser. "supabase": Express API + Supabase. */
  readonly VITE_DATA_SOURCE?: string;
  /** Delay added to every mock call, in milliseconds, so loading states show. */
  readonly VITE_MOCK_LATENCY_MS?: string;
  readonly VITE_API_URL?: string;
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}
