import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import ThemeToggle from "@/components/ThemeToggle";
import { motion, AnimatePresence } from "framer-motion";
import { Home, BookOpen, BarChart3, Calendar, FileText, Play, MessageSquare, Camera, Settings, LogOut, Menu, X, BookMarked } from "lucide-react";
import { useState } from "react";

const navItems = [
  { path: "/", icon: Home, label: "Hub" },
  { path: "/subjects", icon: BookOpen, label: "Learn" },
  { path: "/progress", icon: BarChart3, label: "Progress" },
  { path: "/timetable", icon: Calendar, label: "Timetable" },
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
  const [expanded, setExpanded] = useState(false);

  return (
    <>
      {/* Floating pill nav — bottom on mobile, left on desktop */}
      <motion.div
        className="fixed bottom-4 left-1/2 -translate-x-1/2 md:bottom-auto md:top-1/2 md:left-4 md:-translate-y-1/2 md:translate-x-0 z-50"
        initial={{ y: 100, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 200, damping: 25, delay: 0.3 }}
      >
        <div className="relative">
          {/* Toggle button */}
          <motion.button
            onClick={() => setExpanded(!expanded)}
            className="flex items-center justify-center h-12 w-12 rounded-full bg-card/90 backdrop-blur-xl border border-border/50 shadow-lg shadow-primary/10 hover:shadow-primary/30 transition-shadow"
            whileTap={{ scale: 0.9 }}
            whileHover={{ scale: 1.1 }}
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

          {/* Expanded nav */}
          <AnimatePresence>
            {expanded && (
              <motion.div
                className="absolute bottom-16 left-1/2 -translate-x-1/2 md:bottom-auto md:left-16 md:top-1/2 md:-translate-y-1/2 md:translate-x-0 bg-card/95 backdrop-blur-2xl border border-border/50 rounded-2xl shadow-2xl shadow-primary/10 p-2 min-w-[180px]"
                initial={{ scale: 0.8, opacity: 0, y: 20 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.8, opacity: 0, y: 20 }}
                transition={{ type: "spring", stiffness: 300, damping: 25 }}
              >
                <div className="space-y-0.5">
                  {navItems.map((item, i) => {
                    const active = location.pathname === item.path;
                    return (
                      <motion.button
                        key={item.path}
                        onClick={() => { navigate(item.path); setExpanded(false); }}
                        className={`flex items-center gap-3 w-full px-3 py-2 rounded-xl text-sm font-medium transition-all ${
                          active
                            ? "bg-primary/15 text-primary"
                            : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
                        }`}
                        initial={{ x: -20, opacity: 0 }}
                        animate={{ x: 0, opacity: 1 }}
                        transition={{ delay: i * 0.03 }}
                        whileHover={{ x: 4 }}
                      >
                        <item.icon className="h-4 w-4" />
                        {item.label}
                        {active && (
                          <motion.div
                            className="ml-auto h-1.5 w-1.5 rounded-full bg-primary"
                            layoutId="nav-indicator"
                          />
                        )}
                      </motion.button>
                    );
                  })}
                  <div className="border-t border-border/50 mt-1 pt-1 flex items-center justify-between px-2">
                    <ThemeToggle />
                    <button
                      onClick={() => { signOut(); navigate("/auth"); }}
                      className="text-muted-foreground hover:text-destructive p-2 rounded-lg transition-colors"
                    >
                      <LogOut className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>

      {/* Backdrop */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            className="fixed inset-0 z-40"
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
