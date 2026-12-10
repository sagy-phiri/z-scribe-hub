import { useState, useEffect, createContext, useContext, ReactNode } from "react";
import { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { startAttemptQueueFlusher } from "@/services/attempts";

interface AuthCtx {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthCtx>({ user: null, session: null, loading: true, signOut: async () => {} });
const SESSION_INIT_TIMEOUT_MS = 5_000;

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const stopAttemptQueue = startAttemptQueueFlusher();
    const applySession = (session: Session | null) => {
      if (!active) return;
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);
    };
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      applySession(session);
    });

    const sessionInitTimeout = window.setTimeout(() => {
      console.warn("Supabase session initialization timed out; continuing without a session");
      applySession(null);
    }, SESSION_INIT_TIMEOUT_MS);

    supabase.auth.getSession()
      .then(({ data: { session } }) => {
        window.clearTimeout(sessionInitTimeout);
        applySession(session);
      })
      .catch((error: unknown) => {
        window.clearTimeout(sessionInitTimeout);
        console.error("Could not initialize the Supabase session", error);
        applySession(null);
      });

    // Remember-me: if user opted out, clear stored supabase session when the tab closes.
    const handlePageHide = () => {
      if (localStorage.getItem("zscribe_remember") === "0") {
        Object.keys(localStorage).forEach((k) => {
          if (k.startsWith("sb-") && k.endsWith("-auth-token")) localStorage.removeItem(k);
        });
      }
    };
    window.addEventListener("pagehide", handlePageHide);

    return () => {
      active = false;
      window.clearTimeout(sessionInitTimeout);
      stopAttemptQueue();
      subscription.unsubscribe();
      window.removeEventListener("pagehide", handlePageHide);
    };
  }, []);

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  return (
    <AuthContext.Provider value={{ user, session, loading, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
