import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

export function OfflineBanner() {
  const [offline, setOffline] = useState(() => typeof navigator !== "undefined" && !navigator.onLine);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  if (!offline) return null;

  return (
    <div role="status" className="fixed left-1/2 top-3 z-[70] -translate-x-1/2 rounded-2xl border border-glass bg-glass px-4 py-2 text-sm text-foreground shadow-glass backdrop-blur-xl">
      <WifiOff className="mr-2 inline h-4 w-4" />
      You're offline. We'll sync when you're back.
    </div>
  );
}
