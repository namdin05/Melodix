import type { Profile } from "@melodix/shared/types";
import { useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useRef } from "react";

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
  register(email: string, password: string, displayName: string): Promise<{ needsEmailConfirmation: boolean }>;
  signInAsGuest(displayName: string): Promise<void>;
  logout(): Promise<void>;
}

export const AuthContext = createContext<AuthValue | null>(null);

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}

/** Drops the previous account's cached data when someone else signs in, or on sign-out. */
export function useResetQueriesOnAccountChange(userId: string | null) {
  const client = useQueryClient();
  const previous = useRef(userId);
  useEffect(() => {
    if (previous.current === userId) return;
    previous.current = userId;
    void client.resetQueries();
  }, [client, userId]);
}
