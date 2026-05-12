import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import ThemeToggle from "@/components/ThemeToggle";
import { motion, AnimatePresence } from "framer-motion";
import {
  Home, BookOpen, BarChart3, Calendar, FileText, Play, MessageSquare, Camera,
  Settings, LogOut, Menu, X, BookMarked, Trophy, Users, GraduationCap,
} from "lucide-react";
import { useState } from "react";

const navItems = [
  { path: "/dashboard", icon: Home, label: "Hub" },
  { path: "/subjects", icon: BookOpen, label: "Subjects" },
  { path: "/progress", icon: BarChart3, label: "Progress" },
  { path: "/timetable", icon: Calendar, label: "Timetable" },
  { path: "/exam", icon: GraduationCap, label: "Exam Sim" },
  { path: "/leaderboards", icon: Trophy, label: "Leaderboards" },
  { path: "/buddies", icon: Users, label: "Buddies" },
  { path: "/reports", icon: FileText, label: "Reports" },
  { path: "/syllabi", icon: BookMarked, label: "Syllabi" },
  { path: "/videos", icon: Play, label: "Videos" },
  { path: "/chat", icon: MessageSquare, label: "AI Chat" },
  { path: "/scanner", icon: Camera, label: "Scanner" },
  { path: "/settings", icon: Settings, label: "Settings" },
];

const FloatingNav = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { signOut } = useAuth();
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className="fixed top-4 right-4 z-50">
        <motion.button
          onClick={() => setOpen((o) => !o)}
          className="flex items-center justify-center h-11 w-11 rounded-full bg-card/90 backdrop-blur-xl border border-primary/40 shadow-lg shadow-primary/20"
          whileTap={{ scale: 0.92 }}
          whileHover={{ scale: 1.05 }}
          aria-label="Menu"
        >
          {open ? <X className="h-5 w-5 text-primary" /> : <Menu className="h-5 w-5 text-foreground" />}
        </motion.button>
      </div>

      <AnimatePresence>
        {open && (
          <>
            <motion.div
              className="fixed inset-0 z-40 bg-background/50 backdrop-blur-sm"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
            />
            <motion.nav
              className="fixed top-16 right-4 z-50 w-60 max-h-[80vh] overflow-y-auto bg-card/95 backdrop-blur-xl border border-border/60 rounded-2xl shadow-2xl p-2"
              initial={{ opacity: 0, y: -10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.95 }}
              transition={{ type: "spring", stiffness: 280, damping: 24 }}
            >
              {navItems.map((item) => {
                const active = location.pathname === item.path;
                return (
                  <button
                    key={item.path}
                    onClick={() => { navigate(item.path); setOpen(false); }}
                    className={`flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                      active
                        ? "bg-primary/15 text-primary"
                        : "text-foreground hover:bg-secondary/60"
                    }`}
                  >
                    <item.icon className="h-4 w-4" />
                    {item.label}
                  </button>
                );
              })}
              <div className="flex items-center justify-between gap-2 mt-2 pt-2 border-t border-border/50 px-2">
                <ThemeToggle />
                <button
                  onClick={() => { signOut(); navigate("/auth"); setOpen(false); }}
                  className="flex items-center gap-2 text-sm text-muted-foreground hover:text-destructive px-2 py-1.5 rounded-md transition-colors"
                >
                  <LogOut className="h-4 w-4" /> Sign out
                </button>
              </div>
            </motion.nav>
          </>
        )}
      </AnimatePresence>
    </>
  );
};

export default FloatingNav;
