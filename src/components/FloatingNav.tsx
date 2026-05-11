import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import ThemeToggle from "@/components/ThemeToggle";
import { motion, AnimatePresence } from "framer-motion";
import {
  Home, BookOpen, BarChart3, Calendar, FileText, Play, MessageSquare, Camera,
  Settings, LogOut, Menu, X, BookMarked, Trophy, Users,
} from "lucide-react";
import { useMemo, useState } from "react";

const navItems = [
  { path: "/dashboard", icon: Home, label: "Hub" },
  { path: "/subjects", icon: BookOpen, label: "Learn" },
  { path: "/progress", icon: BarChart3, label: "Progress" },
  { path: "/timetable", icon: Calendar, label: "Timetable" },
  { path: "/leaderboards", icon: Trophy, label: "Leaderboards" },
  { path: "/buddies", icon: Users, label: "Buddies" },
  { path: "/reports", icon: FileText, label: "Reports" },
  { path: "/syllabi", icon: BookMarked, label: "Syllabi" },
  { path: "/videos", icon: Play, label: "Videos" },
  { path: "/chat", icon: MessageSquare, label: "AI Chat" },
  { path: "/scanner", icon: Camera, label: "Scanner" },
  { path: "/settings", icon: Settings, label: "Settings" },
];

// Archimedean spiral positions r = a + b*i
const computeSpiral = (count: number) => {
  const a = 60;        // start radius
  const b = 14;        // radial spacing per item
  const angleStep = 0.95; // radians per item (~54°) — keeps single open spiral
  return Array.from({ length: count }, (_, i) => {
    const r = a + b * i;
    const theta = -Math.PI / 2 + i * angleStep; // start pointing up
    return { x: Math.cos(theta) * r, y: Math.sin(theta) * r };
  });
};

const FloatingNav = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { signOut } = useAuth();
  const [expanded, setExpanded] = useState(false);

  const positions = useMemo(() => computeSpiral(navItems.length), []);

  // Per-item floating drift offsets (deterministic per index)
  const drift = useMemo(
    () =>
      navItems.map((_, i) => ({
        dx: 6 + (i % 3) * 2,
        dy: 6 + ((i + 1) % 3) * 2,
        duration: 3.2 + ((i * 0.37) % 2),
        delay: (i * 0.13) % 1.5,
      })),
    []
  );

  return (
    <>
      <motion.div
        className="fixed bottom-6 left-1/2 -translate-x-1/2 md:bottom-auto md:top-1/2 md:left-6 md:-translate-y-1/2 md:translate-x-0 z-50"
        initial={{ y: 100, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 200, damping: 25, delay: 0.3 }}
      >
        <div className="relative">
          {/* Toggle button (the spiral origin) */}
          <motion.button
            onClick={() => setExpanded((e) => !e)}
            className="relative z-10 flex items-center justify-center h-14 w-14 rounded-full bg-card/90 backdrop-blur-xl border border-primary/40 shadow-lg shadow-primary/30 hover:shadow-primary/50 transition-shadow"
            whileTap={{ scale: 0.9 }}
            whileHover={{ scale: 1.08 }}
            animate={expanded ? { rotate: 360 } : { rotate: 0 }}
            transition={{ duration: 0.6, type: "spring" }}
          >
            <AnimatePresence mode="wait">
              {expanded ? (
                <motion.div key="close" initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }}>
                  <X className="h-5 w-5 text-primary" />
                </motion.div>
              ) : (
                <motion.div key="menu" initial={{ rotate: 90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: -90, opacity: 0 }}>
                  <Menu className="h-5 w-5 text-foreground" />
                </motion.div>
              )}
            </AnimatePresence>
          </motion.button>

          {/* Spiral items */}
          <AnimatePresence>
            {expanded &&
              navItems.map((item, i) => {
                const active = location.pathname === item.path;
                const { x, y } = positions[i];
                const d = drift[i];
                return (
                  <motion.button
                    key={item.path}
                    onClick={() => { navigate(item.path); setExpanded(false); }}
                    className={`absolute top-1/2 left-1/2 -mt-6 -ml-6 h-12 w-12 rounded-full backdrop-blur-xl border flex items-center justify-center shadow-lg ${
                      active
                        ? "bg-primary text-primary-foreground border-primary shadow-primary/50"
                        : "bg-card/95 text-foreground border-border/50 hover:border-primary/60"
                    }`}
                    initial={{ x: 0, y: 0, scale: 0, opacity: 0 }}
                    animate={{
                      x: [x, x + d.dx, x - d.dx, x],
                      y: [y, y - d.dy, y + d.dy, y],
                      scale: 1,
                      opacity: 1,
                    }}
                    exit={{ x: 0, y: 0, scale: 0, opacity: 0, transition: { duration: 0.25, delay: (navItems.length - i) * 0.02 } }}
                    transition={{
                      x: { duration: d.duration, repeat: Infinity, ease: "easeInOut", delay: 0.4 + d.delay, times: [0, 0.33, 0.66, 1] },
                      y: { duration: d.duration, repeat: Infinity, ease: "easeInOut", delay: 0.4 + d.delay, times: [0, 0.33, 0.66, 1] },
                      scale: { type: "spring", stiffness: 260, damping: 18, delay: i * 0.04 },
                      opacity: { duration: 0.2, delay: i * 0.04 },
                    }}
                    whileHover={{ scale: 1.2, zIndex: 20 }}
                    whileTap={{ scale: 0.9 }}
                    aria-label={item.label}
                    title={item.label}
                  >
                    <item.icon className="h-5 w-5" />
                    {active && (
                      <motion.span
                        layoutId="spiral-active-glow"
                        className="absolute inset-0 rounded-full ring-2 ring-primary/60"
                      />
                    )}
                    <span className="absolute top-full mt-1 text-[9px] font-semibold whitespace-nowrap text-muted-foreground bg-card/80 backdrop-blur px-1.5 py-0.5 rounded pointer-events-none">
                      {item.label}
                    </span>
                  </motion.button>
                );
              })}
          </AnimatePresence>

          {/* Utilities (theme + signout) — appear opposite the spiral */}
          <AnimatePresence>
            {expanded && (
              <motion.div
                className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center gap-1 bg-card/90 backdrop-blur-xl border border-border/50 rounded-full px-2 py-1 shadow-lg"
                style={{ x: -90, y: 80 }}
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0, opacity: 0 }}
                transition={{ delay: 0.2 }}
              >
                <ThemeToggle />
                <button
                  onClick={() => { signOut(); navigate("/auth"); }}
                  className="text-muted-foreground hover:text-destructive p-2 rounded-full transition-colors"
                  aria-label="Sign out"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>

      {/* Backdrop */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            className="fixed inset-0 z-40 bg-background/40 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setExpanded(false)}
          />
        )}
      </AnimatePresence>
    </>
  );
};

export default FloatingNav;
