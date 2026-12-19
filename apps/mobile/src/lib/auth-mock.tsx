import type { Profile } from "@melodix/shared/types";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AuthContext, type AuthValue, useResetQueriesOnAccountChange } from "./auth-context";
import { mockBackend } from "./mock";

/** Demo sign-in: any password works for the demo accounts, and new accounts stay on this device. */
export function MockAuthProvider({ children }: { children: ReactNode }) {
  const backend = mockBackend();
  const client = useQueryClient();
  const [profile, setProfile] = useState<Profile | null>(() => backend.auth.currentUser());

  useEffect(() => backend.events.subscribe((event) => {
    if (event.type === "auth") setProfile(backend.auth.currentUser());
    // Demo data was reset: refetch what is on screen.
    if (event.type === "data") void client.invalidateQueries();
  }), [backend, client]);
  useResetQueriesOnAccountChange(profile?.id ?? null);

  const value = useMemo<AuthValue>(() => ({
    user: profile ? { id: profile.id, email: profile.email, isAnonymous: Boolean(profile.isAnonymous) } : null,
    profile,
    loading: false,
    login: async (email, password) => { setProfile(await backend.auth.signIn(email, password)); },
    register: async (email, password, displayName) => {
      setProfile(await backend.auth.register({ email, password, displayName }));
      return { needsEmailConfirmation: false };
    },
    signInAsGuest: async (displayName) => { setProfile(await backend.auth.signInAsGuest(displayName)); },
    logout: async () => {
      await backend.auth.signOut();
      setProfile(null);
    }
  }), [backend, profile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
