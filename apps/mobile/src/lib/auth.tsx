import { MockAuthProvider } from "./auth-mock";
import { SupabaseAuthProvider } from "./auth-supabase";
import { isMock } from "./config";

export { useAuth, type AuthUser, type AuthValue } from "./auth-context";

/** Demo accounts in mock mode, Supabase Auth otherwise (see EXPO_PUBLIC_DATA_SOURCE). */
export const AuthProvider = isMock ? MockAuthProvider : SupabaseAuthProvider;
