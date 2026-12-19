import { useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { mockBackend } from "@/lib/mock-backend";
import type { Profile } from "@/types/api";
import { AuthContext, type AuthValue, useResetQueriesOnAccountChange } from "./auth-context";

/** Demo sign-in: any password works for the demo accounts, and new accounts stay in this browser. */
export function MockAuthProvider({ children }: { children: React.ReactNode }) {
  const backend = mockBackend();
  const client = useQueryClient();
  const [profile, setProfile] = React.useState<Profile | null>(() => backend.auth.currentUser());

  React.useEffect(() => backend.events.subscribe((event) => {
    // Also fires when another tab signs in or out, since tabs share the demo session.
    if (event.type === "auth") setProfile(backend.auth.currentUser());
    // Demo data was reset, or changed in another tab: refetch what is on screen.
    if (event.type === "data") void client.invalidateQueries();
  }), [backend, client]);
  useResetQueriesOnAccountChange(profile?.id ?? null);

  const value = React.useMemo<AuthValue>(() => ({
    user: profile ? { id: profile.id, email: profile.email, isAnonymous: Boolean(profile.isAnonymous) } : null,
    profile,
    loading: false,
    login: async (email, password) => { setProfile(await backend.auth.signIn(email, password)); },
    register: async (input) => {
      setProfile(await backend.auth.register(input));
      return { needsEmailConfirmation: false };
    },
    signInAsGuest: async (displayName) => { setProfile(await backend.auth.signInAsGuest(displayName)); },
    logout: async () => {
      await backend.auth.signOut();
      setProfile(null);
    },
    refreshProfile: async () => { setProfile(backend.auth.currentUser()); }
  }), [backend, profile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
