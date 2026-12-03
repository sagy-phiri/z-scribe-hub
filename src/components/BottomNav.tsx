import { useRef, useState } from "react";
import { useAdminAccess } from "@/hooks/useAdminAccess";
import { useNavigate, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Home,
  Target,
  MessageCircle,
  BarChart3,
  LayoutGrid,
  BookOpen,
  GraduationCap,
  Calendar,
  FileText,
  PlaySquare,
  Camera,
  ClipboardList,
  Trophy,
  Users,
  Settings as SettingsIcon,
  X,
} from "lucide-react";
import DatabaseSwitcher from "@/components/DatabaseSwitcher";

const primary = [
  { label: "Hub", icon: Home, path: "/dashboard" },
  { label: "Practice", icon: Target, path: "/subjects" },
  { label: "Menu", icon: LayoutGrid, path: "__menu__" },
  { label: "AI Chat", icon: MessageCircle, path: "/chat" },
  { label: "Progress", icon: BarChart3, path: "/progress" },
];

const menuItems = [
  { label: "Hub", icon: Home, path: "/dashboard" },
  { label: "Subjects", icon: BookOpen, path: "/subjects" },
  { label: "Exam Sim", icon: GraduationCap, path: "/exam" },
  { label: "PaperPractice", icon: FileText, path: "/paper-practice" },
  { label: "Timetable", icon: Calendar, path: "/timetable" },
  { label: "Syllabi", icon: FileText, path: "/syllabi" },
  { label: "Videos", icon: PlaySquare, path: "/videos" },
  { label: "Scanner", icon: Camera, path: "/scanner" },
  { label: "Reports", icon: ClipboardList, path: "/reports" },
  { label: "Leaderboards", icon: Trophy, path: "/leaderboards" },
  { label: "Buddies", icon: Users, path: "/buddies" },
  { label: "Settings", icon: SettingsIcon, path: "/settings" },
];

const adminItems = [
  { label: "Admin Dashboard", icon: LayoutGrid, path: "/admin" },
  { label: "Summary Studio", icon: FileText, path: "/admin/summary-studio" },
  { label: "Questions Studio", icon: ClipboardList, path: "/admin/questions-studio" },
  { label: "Visuals Studio", icon: LayoutGrid, path: "/admin/visuals-studio" },
  { label: "Examiner", icon: GraduationCap, path: "/admin/examiner" },
  { label: "Subject Builder", icon: BookOpen, path: "/admin/subject-builder" },
  { label: "Videos Manager", icon: PlaySquare, path: "/admin/videos" },
  { label: "Users & Roles", icon: Users, path: "/admin/users-roles" },
  { label: "AI Settings", icon: SettingsIcon, path: "/admin/ai" },
];

const BottomNav = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const { isSuperAdmin } = useAdminAccess();
  const isHome = pathname === "/dashboard" || pathname === "/";
  const closeTimer = useRef<number | null>(null);
  const hoverOpen = () => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    if (window.matchMedia("(hover: hover)").matches) setMenuOpen(true);
  };
  const hoverClose = () => {
    if (!window.matchMedia("(hover: hover)").matches) return;
    closeTimer.current = window.setTimeout(() => setMenuOpen(false), 220);
  };

  const go = (path: string) => {
    if (path === "__menu__") {
      setMenuOpen((v) => !v);
      return;
    }
    setMenuOpen(false);
    navigate(path);
  };

  return (
    <>
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            key="overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setMenuOpen(false)}
            className="fixed inset-0 z-40 bg-foreground/10 backdrop-blur-md"
            aria-hidden
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {menuOpen && (
          <motion.div
            key="menu"
            initial={{ y: 24, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 16, opacity: 0, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            onMouseEnter={isHome ? undefined : hoverOpen}
            onMouseLeave={isHome ? undefined : hoverClose}
            className={isHome
              ? "fixed inset-x-3 mx-auto bottom-[calc(88px+env(safe-area-inset-bottom))] z-50 max-w-xl md:max-w-2xl"
              : "fixed left-3 right-3 sm:right-auto bottom-[calc(76px+env(safe-area-inset-bottom))] z-50 sm:w-[28rem]"}
          >
            <div className="rounded-3xl bg-white/85 backdrop-blur-2xl border border-white/60 shadow-[0_30px_60px_-20px_rgba(30,41,99,0.25)] p-4 max-h-[calc(100dvh-120px-env(safe-area-inset-bottom))] overflow-y-auto overscroll-contain">
              <div className="flex items-center justify-between px-1 pb-3">
                <p className="text-[13px] font-semibold text-slate-900">Quick menu</p>
                <button
                  onClick={() => setMenuOpen(false)}
                  className="h-7 w-7 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center"
                  aria-label="Close menu"
                >
                  <X className="h-3.5 w-3.5 text-slate-700" strokeWidth={2} />
                </button>
              </div>
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
                {menuItems.map((m, i) => (
                  <motion.button
                    key={m.label}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.02 * i, duration: 0.2 }}
                    onClick={() => go(m.path)}
                    className="flex flex-col items-center justify-center gap-1.5 py-3 rounded-2xl bg-gradient-to-b from-slate-50 to-white hover:from-blue-50 hover:to-white border border-slate-100 transition-colors"
                  >
                    <span className="h-9 w-9 rounded-xl bg-gradient-to-br from-blue-500/10 via-cyan-400/10 to-purple-500/10 flex items-center justify-center">
                      <m.icon className="h-[18px] w-[18px] text-blue-600" strokeWidth={1.75} />
                    </span>
                    <span className="text-[10px] font-medium text-slate-700 leading-none text-center">
                      {m.label}
                    </span>
                  </motion.button>
                ))}
              </div>
              {isSuperAdmin && (
                <div className="mt-4 border-t border-slate-200 pt-3">
                  <p className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-blue-700">Admin workspace</p>
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
                    {adminItems.map((m, i) => (
                      <motion.button
                        key={m.label}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.02 * i, duration: 0.2 }}
                        onClick={() => go(m.path)}
                        className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-blue-100 bg-gradient-to-b from-blue-50 to-white py-3 transition-colors hover:from-blue-100"
                      >
                        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-100/70">
                          <m.icon className="h-[18px] w-[18px] text-blue-700" strokeWidth={1.75} />
                        </span>
                        <span className="text-center text-[10px] font-medium leading-none text-slate-700">{m.label}</span>
                      </motion.button>
                    ))}
                  </div>
                  <div className="mt-3 border-t border-border pt-3">
                    <DatabaseSwitcher />
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {!isHome && (
        <button
          onClick={() => setMenuOpen((v) => !v)}
          onMouseEnter={hoverOpen}
          onMouseLeave={hoverClose}
          aria-label="Open menu"
          aria-expanded={menuOpen}
          className={`fixed bottom-4 left-4 z-50 flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-lg shadow-blue-500/30 transition-transform mb-[env(safe-area-inset-bottom)] ${menuOpen ? "scale-95" : "hover:scale-105"}`}
          style={{ background: "linear-gradient(135deg, #3b82f6 0%, #06b6d4 50%, #a855f7 100%)" }}
        >
          <LayoutGrid className="h-[22px] w-[22px]" strokeWidth={2.25} />
        </button>
      )}

      {isHome && <nav
        className="fixed bottom-0 inset-x-0 z-50 pb-[env(safe-area-inset-bottom)]"
        aria-label="Primary"
      >
        <div className="mx-auto max-w-xl md:max-w-2xl px-3 pb-3">
          <ul className="grid grid-cols-5 items-end bg-white/85 backdrop-blur-2xl border border-white/60 rounded-[28px] shadow-[0_18px_40px_-14px_rgba(30,41,99,0.25)] px-1.5 py-1.5">
            {primary.map((it) => {
              const isMenuBtn = it.path === "__menu__";
              const active = !isMenuBtn && pathname === it.path;
              const isMenuActive = isMenuBtn && menuOpen;
              return (
                <li key={it.label} className="flex justify-center">
                  {isMenuBtn ? (
                    <button
                      onClick={() => go(it.path)}
                      className={`relative -mt-6 h-14 w-14 rounded-2xl flex flex-col items-center justify-center text-white shadow-lg shadow-blue-500/30 transition-transform ${
                        isMenuActive ? "rotate-45 scale-95" : "hover:scale-105"
                      }`}
                      style={{
                        background:
                          "linear-gradient(135deg, #3b82f6 0%, #06b6d4 50%, #a855f7 100%)",
                      }}
                      aria-label="Open menu"
                      aria-expanded={menuOpen}
                    >
                      <it.icon className="h-[22px] w-[22px]" strokeWidth={2.25} />
                    </button>
                  ) : (
                    <button
                      onClick={() => go(it.path)}
                      className={`w-full flex flex-col items-center justify-center gap-0.5 py-2 px-1 text-[10px] font-semibold transition-colors ${
                        active ? "text-blue-600" : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      <it.icon
                        className="h-[22px] w-[22px]"
                        strokeWidth={active ? 2.25 : 1.75}
                      />
                      <span>{it.label}</span>
                      {active && (
                        <span className="h-1 w-1 rounded-full bg-blue-600" aria-hidden />
                      )}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </nav>}
    </>
  );
};

export default BottomNav;
