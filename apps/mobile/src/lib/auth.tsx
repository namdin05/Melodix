import type { Profile } from "@melodix/shared/types";
import type { Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "./api";
import { supabase } from "./supabase";

interface AuthValue {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  login(email: string, password: string): Promise<void>;
  register(email: string, password: string, displayName: string): Promise<{ needsEmailConfirmation: boolean }>;
  signInAsGuest(displayName: string): Promise<void>;
  logout(): Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (next: Session | null) => {
    if (!next) return setProfile(null);
    try {
      setProfile((await api.me()).data);
    } catch {
      setProfile(null);
    }
  }, []);

  useEffect(() => {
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
    session, profile, loading,
    login: async (email, password) => {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw new Error("Email or password is incorrect");
      setSession(data.session);
      await loadProfile(data.session);
    },
    register: async (email, password, displayName) => {
      const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { display_name: displayName } } });
      if (error) throw new Error(error.message);
      if (data.session) { setSession(data.session); await loadProfile(data.session); }
      return { needsEmailConfirmation: !data.session };
    },
    signInAsGuest: async (displayName) => {
      const { data, error } = await supabase.auth.signInAnonymously({ options: { data: { display_name: displayName } } });
      if (error || !data.session) throw new Error("Guest access is unavailable. Please sign in.");
      setSession(data.session);
      await loadProfile(data.session);
    },
    logout: async () => {
      await supabase.auth.signOut();
      setSession(null);
      setProfile(null);
    }
  }), [loadProfile, loading, profile, session]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
