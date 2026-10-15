import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { hasPasskeyHere, passkeysSupported } from "@/hooks/usePasskeys";

const OPEN_PATHS = ["/", "/landing", "/auth", "/reset-password", "/setup-passkey", "/.lovable/oauth/consent"];
const SESSION_START_KEY = "zscribe_session_started";
const PASSKEY_SKIPPED_KEY = "zscribe_passkey_skipped:";
const MAX_SESSION_MS = 30 * 24 * 60 * 60 * 1000;

/** Offers passkey enrolment after sign-in and caps device sessions at 30 days. */
const PasskeyGate = ({ children }: { children: React.ReactNode }) => {
  const { user, loading, signOut } = useAuth();
  const { pathname } = useLocation();
  const [needsSetup, setNeedsSetup] = useState(false);
  const [checkedFor, setCheckedFor] = useState<string | null>(null);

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

  // Setup page announces success so we don't bounce back on stale state.
  useEffect(() => {
    const done = () => setNeedsSetup(false);
    window.addEventListener("zscribe:passkey-added", done);
    return () => window.removeEventListener("zscribe:passkey-added", done);
  }, []);

  useEffect(() => {
    if (!user) { localStorage.removeItem(SESSION_START_KEY); return; }
    if (localStorage.getItem(`${PASSKEY_SKIPPED_KEY}${user.id}`) === "1") {
      setNeedsSetup(false);
      setCheckedFor(user.id);
      return;
    }
    if (!passkeysSupported()) { setCheckedFor(user.id); return; }
    hasPasskeyHere()
      .then((has) => setNeedsSetup(!has))
      .catch(() => setNeedsSetup(false))
      .finally(() => setCheckedFor(user.id));
  }, [user]);

  if (loading || !user || OPEN_PATHS.includes(pathname)) return <>{children}</>;
  if (checkedFor !== user.id) return null;
  if (needsSetup) return <Navigate to={`/setup-passkey?next=${encodeURIComponent(pathname)}`} replace />;
  return <>{children}</>;
};

export default PasskeyGate;
