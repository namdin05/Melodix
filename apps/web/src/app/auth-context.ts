import { useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import type { Profile } from "@/types/api";

export interface RegisterInput { email: string; password: string; displayName?: string; }

/** The signed-in account, whichever data source the app runs on. */
export interface AuthUser {
  id: string;
  email: string | null;
  isAnonymous: boolean;
}

export interface AuthValue {
  user: AuthUser | null;
  profile: Profile | null;
  loading: boolean;
  login(email: string, password: string): Promise<void>;
  register(input: RegisterInput): Promise<{ needsEmailConfirmation: boolean }>;
  /** Anonymous session for room guests (with Supabase, this needs Anonymous Sign-ins). */
  signInAsGuest(displayName: string): Promise<void>;
  logout(): Promise<void>;
  refreshProfile(): Promise<void>;
}

export const AuthContext = React.createContext<AuthValue | null>(null);

export function useAuth(): AuthValue {
  const value = React.useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}

/** Drops the previous account's cached data when someone else signs in, or on sign-out. */
export function useResetQueriesOnAccountChange(userId: string | null) {
  const client = useQueryClient();
  const previous = React.useRef(userId);
  React.useEffect(() => {
    if (previous.current === userId) return;
    previous.current = userId;
    void client.resetQueries();
  }, [client, userId]);
}
