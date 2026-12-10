import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { authConfigured, supabase } from "./supabase";
import { setAuthToken } from "./api";

type AuthState = {
  configured: boolean;
  ready: boolean;
  session: Session | null;
  email: string | null;
  error: string | null;
  signIn: (email: string, password: string) => Promise<boolean>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(!authConfigured);
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;
    let alive = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      setSession(data.session ?? null);
      setAuthToken(data.session?.access_token ?? null);
      setReady(true);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === "SIGNED_OUT" || event === "TOKEN_REFRESHED") setError(null);
      setSession(next ?? null);
      setAuthToken(next?.access_token ?? null);
      // an expired refresh token ends the session; supabase-js emits SIGNED_OUT
      if (event === "SIGNED_OUT") setError("Session expired. Sign in again.");
    });

    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) return false;
    setError(null);
    const { data, error: err } = await supabase.auth.signInWithPassword({ email, password });
    if (err) {
      setError(err.message);
      return false;
    }
    setSession(data.session ?? null);
    setAuthToken(data.session?.access_token ?? null);
    return true;
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
    setAuthToken(null);
  }, []);

  const value = useMemo<AuthState>(() => ({
    configured: authConfigured,
    ready,
    session,
    email: session?.user.email ?? null,
    error,
    signIn,
    signOut,
  }), [ready, session, error, signIn, signOut]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAuth outside AuthProvider");
  return ctx;
}
