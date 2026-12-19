import { isMock } from "@/lib/config";
import { MockAuthProvider } from "./mock-auth-provider";
import { SupabaseAuthProvider } from "./supabase-auth-provider";

export { useAuth, type AuthUser, type AuthValue } from "./auth-context";

/** Demo accounts in mock mode, Supabase Auth otherwise (see VITE_DATA_SOURCE). */
export const AuthProvider = isMock ? MockAuthProvider : SupabaseAuthProvider;
