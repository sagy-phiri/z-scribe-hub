import { useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";

const SESSION_START_KEY = "zscribe_session_started";
const MAX_SESSION_MS = 30 * 24 * 60 * 60 * 1000;

/** Enforces the 30-day device session cap. */
const PasskeyGate = ({ children }: { children: React.ReactNode }) => {
  const { user, signOut } = useAuth();

  // 30-day device session cap.
  useEffect(() => {
    if (!user) return;
    const started = Number(localStorage.getItem(SESSION_START_KEY) || 0);
    if (!started) localStorage.setItem(SESSION_START_KEY, String(Date.now()));
    else if (Date.now() - started > MAX_SESSION_MS) {
      localStorage.removeItem(SESSION_START_KEY);
      signOut();
    }
  }, [user, signOut]);

  useEffect(() => {
    if (!user) localStorage.removeItem(SESSION_START_KEY);
  }, [user]);

  return <>{children}</>;
};

export default PasskeyGate;
