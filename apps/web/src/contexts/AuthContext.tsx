import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Session } from "@supabase/supabase-js";
import { configurationError, supabase } from "../lib/supabase";
import {
  errorMessage,
  sessionRead,
  sessionRemove,
  sessionWrite,
} from "../lib/storage";
type AuthState = {
  user: { id: string } | null;
  session: Session | null;
  demo: boolean;
  loading: boolean;
  error: string | null;
  signIn: () => Promise<void>;
  enterDemo: () => void;
  signOut: () => Promise<void>;
};
const AuthContext = createContext<AuthState | null>(null);
export const DEMO_USER_ID = "demo-alex";
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null),
    [demo, setDemo] = useState(
      !supabase && !configurationError && sessionRead("gs-demo") === "yes",
    ),
    [loading, setLoading] = useState(Boolean(supabase)),
    [error, setError] = useState<string | null>(configurationError);
  useEffect(() => {
    if (!supabase) return;
    let live = true;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, next) => {
      if (live) {
        setSession(next);
        setLoading(false);
      }
    });
    void supabase.auth
      .getSession()
      .then(({ data, error: err }) => {
        if (live) {
          setSession(data.session);
          if (err) setError(err.message);
          setLoading(false);
        }
      })
      .catch((e) => {
        if (live) {
          setError(errorMessage(e));
          setLoading(false);
        }
      });
    return () => {
      live = false;
      subscription.unsubscribe();
    };
  }, []);
  const signIn = useCallback(async () => {
    if (!supabase)
      throw new Error(
        configurationError ??
          "Add your Supabase environment variables to enable Google sign-in.",
      );
    setError(null);
    const path = window.location.pathname;
    sessionWrite(
      "gs-return-to",
      sessionRead("gs-pending-import")
        ? "/import"
        : ["/calendar", "/friends", "/import", "/settings"].includes(path)
          ? path
          : "/calendar",
    );
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        scopes: "openid email profile",
      },
    });
    if (error) {
      setError(error.message);
      throw error;
    }
  }, []);
  const enterDemo = useCallback(() => {
    if (!supabase && !configurationError) {
      sessionWrite("gs-demo", "yes");
      setDemo(true);
    }
  }, []);
  const signOut = useCallback(async () => {
    if (supabase) {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    }
    sessionRemove("gs-demo");
    sessionRemove("gs-pending-import");
    setDemo(false);
    setSession(null);
  }, []);
  const value = useMemo(
    () => ({
      user: session?.user ?? (demo ? { id: DEMO_USER_ID } : null),
      session,
      demo,
      loading,
      error,
      signIn,
      enterDemo,
      signOut,
    }),
    [session, demo, loading, error, signIn, enterDemo, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("AuthProvider missing");
  return ctx;
}
