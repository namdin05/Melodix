import type { Session } from "@supabase/supabase-js";
import * as React from "react";
import { apiRequest } from "@/lib/api-client";
import { getSupabase } from "@/lib/supabase";
import type { ApiEnvelope, Profile } from "@/types/api";
import { AuthContext, type AuthValue, useResetQueriesOnAccountChange } from "./auth-context";

/** Supabase Auth: email and password, plus anonymous sessions for room guests. */
export function SupabaseAuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = React.useState<Session | null>(null);
  const [profile, setProfile] = React.useState<Profile | null>(null);
  const [loading, setLoading] = React.useState(true);
  useResetQueriesOnAccountChange(session?.user.id ?? null);

  const loadProfile = React.useCallback(async (nextSession: Session | null) => {
    if (!nextSession) { setProfile(null); return; }
    try {
      const result = await apiRequest<ApiEnvelope<Profile>>("/me", {}, nextSession.access_token);
      setProfile(result.data);
    } catch {
      setProfile(null);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    void getSupabase().then(async (supabase) => {
      if (!active) return;
      const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
        if (!active) return;
        setSession(nextSession);
        window.setTimeout(() => void loadProfile(nextSession), 0);
      });
      unsubscribe = () => listener.subscription.unsubscribe();
      const { data } = await supabase.auth.getSession();
      if (!active) return;
      setSession(data.session);
      await loadProfile(data.session);
    }).catch(() => {
      // Missing configuration: show the sign-in page, which reports the error on submit.
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; unsubscribe?.(); };
  }, [loadProfile]);

  const value = React.useMemo<AuthValue>(() => ({
    user: session ? { id: session.user.id, email: session.user.email ?? null, isAnonymous: Boolean(session.user.is_anonymous) } : null,
    profile,
    loading,
    login: async (email, password) => {
      const supabase = await getSupabase();
      const result = await supabase.auth.signInWithPassword({ email, password });
      if (result.error) throw new Error("Email or password is incorrect");
      setSession(result.data.session);
      await loadProfile(result.data.session);
    },
    register: async ({ email, password, displayName }) => {
      const supabase = await getSupabase();
      const result = await supabase.auth.signUp({
        email,
        password,
        options: { data: displayName ? { display_name: displayName } : {} }
      });
      if (result.error) throw new Error(result.error.message.includes("registered") ? "An account already exists for this email" : "Unable to create account");
      if (result.data.session) {
        setSession(result.data.session);
        await loadProfile(result.data.session);
      }
      return { needsEmailConfirmation: !result.data.session };
    },
    signInAsGuest: async (displayName) => {
      const supabase = await getSupabase();
      const result = await supabase.auth.signInAnonymously({ options: { data: { display_name: displayName } } });
      if (result.error || !result.data.session) throw new Error("Guest access is unavailable. Please sign in instead.");
      setSession(result.data.session);
      await loadProfile(result.data.session);
    },
    logout: async () => {
      await (await getSupabase()).auth.signOut();
      setSession(null);
      setProfile(null);
    },
    refreshProfile: async () => loadProfile(session)
  }), [loadProfile, loading, profile, session]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
