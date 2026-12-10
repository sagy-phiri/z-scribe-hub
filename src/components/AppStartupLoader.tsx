import appIcon from "@/assets/app-icon.png";
import { useAuth } from "@/hooks/useAuth";

export function AppStartupLoader() {
  const { loading } = useAuth();

  if (!loading) return null;

  return (
    <div
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-gradient-to-br from-[#EEF4FF] via-[#F8FBFF] to-[#EAF7FF] px-6 text-slate-900"
      role="status"
      aria-label="Loading Z-Scribe"
      aria-live="polite"
    >
      <img
        src={appIcon}
        alt=""
        width={112}
        height={112}
        className="app-startup-icon h-28 w-28 object-contain"
      />
      <p className="mt-6 font-heading text-xl font-semibold tracking-tight">Z-Scribe</p>
      <p className="mt-2 text-sm text-slate-600">Preparing your study space...</p>
      <div className="app-startup-progress mt-8 h-1 w-36 overflow-hidden rounded-full bg-slate-900/10">
        <span className="block h-full w-1/3 rounded-full bg-gradient-to-r from-blue-500 via-cyan-400 to-violet-500" />
      </div>
    </div>
  );
}
