import type { Session, User } from "@supabase/supabase-js";
import * as React from "react";
import { apiRequest } from "@/lib/api-client";
import { supabase } from "@/lib/supabase";
import type { ApiEnvelope, Profile } from "@/types/api";

interface RegisterInput { email: string; password: string; displayName?: string; }
interface AuthValue {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  login(email: string, password: string): Promise<void>;
  register(input: RegisterInput): Promise<{ needsEmailConfirmation: boolean }>;
  /** Anonymous session for room guests (requires Anonymous Sign-ins in Supabase Auth). */
  signInAsGuest(displayName: string): Promise<void>;
  logout(): Promise<void>;
  refreshProfile(): Promise<void>;
}

const AuthContext = React.createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = React.useState<Session | null>(null);
  const [profile, setProfile] = React.useState<Profile | null>(null);
  const [loading, setLoading] = React.useState(true);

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
    void supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      await loadProfile(data.session);
      if (active) setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      window.setTimeout(() => void loadProfile(nextSession), 0);
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, [loadProfile]);

  const value = React.useMemo<AuthValue>(() => ({
    user: session?.user ?? null,
    session,
    profile,
    loading,
    login: async (email, password) => {
      const result = await supabase.auth.signInWithPassword({ email, password });
      if (result.error) throw new Error("Email or password is incorrect");
      setSession(result.data.session);
      await loadProfile(result.data.session);
    },
    register: async ({ email, password, displayName }) => {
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
      const result = await supabase.auth.signInAnonymously({ options: { data: { display_name: displayName } } });
      if (result.error || !result.data.session) throw new Error("Guest access is unavailable. Please sign in instead.");
      setSession(result.data.session);
      await loadProfile(result.data.session);
    },
    logout: async () => {
      await supabase.auth.signOut();
      setSession(null);
      setProfile(null);
    },
    refreshProfile: async () => loadProfile(session)
  }), [loadProfile, loading, profile, session]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = React.useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
