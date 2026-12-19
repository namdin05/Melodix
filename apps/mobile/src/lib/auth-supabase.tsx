import type { Profile } from "@melodix/shared/types";
import type { Session } from "@supabase/supabase-js";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "./api";
import { AuthContext, type AuthValue, useResetQueriesOnAccountChange } from "./auth-context";
import { getSupabase } from "./supabase";

/** Supabase Auth: email and password, plus anonymous sessions for room guests. */
export function SupabaseAuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  useResetQueriesOnAccountChange(session?.user.id ?? null);

  const loadProfile = useCallback(async (next: Session | null) => {
    if (!next) return setProfile(null);
    try {
      setProfile((await api.me()).data);
    } catch {
      setProfile(null);
    }
  }, []);

  useEffect(() => {
    const supabase = getSupabase();
    let active = true;
    void supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      await loadProfile(data.session);
      if (active) setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setTimeout(() => void loadProfile(next), 0);
    });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, [loadProfile]);

  const value = useMemo<AuthValue>(() => ({
    user: session ? { id: session.user.id, email: session.user.email ?? null, isAnonymous: Boolean(session.user.is_anonymous) } : null,
    profile,
    loading,
    login: async (email, password) => {
      const { data, error } = await getSupabase().auth.signInWithPassword({ email, password });
      if (error) throw new Error("Email or password is incorrect");
      setSession(data.session);
      await loadProfile(data.session);
    },
    register: async (email, password, displayName) => {
      const { data, error } = await getSupabase().auth.signUp({ email, password, options: { data: { display_name: displayName } } });
      if (error) throw new Error(error.message);
      if (data.session) { setSession(data.session); await loadProfile(data.session); }
      return { needsEmailConfirmation: !data.session };
    },
    signInAsGuest: async (displayName) => {
      const { data, error } = await getSupabase().auth.signInAnonymously({ options: { data: { display_name: displayName } } });
      if (error || !data.session) throw new Error("Guest access is unavailable. Please sign in.");
      setSession(data.session);
      await loadProfile(data.session);
    },
    logout: async () => {
      await getSupabase().auth.signOut();
      setSession(null);
      setProfile(null);
    }
  }), [loadProfile, loading, profile, session]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
