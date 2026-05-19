import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useAdminAccess } from "@/hooks/useAdminAccess";
import { Button } from "@/components/ui/button";
import ThemeToggle from "@/components/ThemeToggle";
import {
  Home, BookOpen, BarChart3, Calendar, Menu, X, LogOut, FileText, Play,
  MessageSquare, Camera, Settings, Shield, Layers, HelpCircle, Image as ImageIcon, Users,
} from "lucide-react";

const navItems = [
  { path: "/", label: "Home", icon: Home },
  { path: "/subjects", label: "Subjects", icon: BookOpen },
  { path: "/progress", label: "Progress", icon: BarChart3 },
  { path: "/timetable", label: "Timetable", icon: Calendar },
  { path: "/reports", label: "Reports", icon: FileText },
  { path: "/videos", label: "Videos", icon: Play },
  { path: "/chat", label: "AI Chat", icon: MessageSquare },
  { path: "/scanner", label: "Scanner", icon: Camera },
  { path: "/settings", label: "Settings", icon: Settings },
];

const adminItems = [
  { path: "/admin/subject-builder", label: "Subject Builder", icon: Layers, perm: "subject_builder.view" },
  { path: "/admin/summary-studio", label: "Summary Studio", icon: FileText, perm: "summary_studio.view" },
  { path: "/admin/questions-studio", label: "Questions Studio", icon: HelpCircle, perm: "questions_studio.view" },
  { path: "/admin/visuals-studio", label: "Visuals Studio", icon: ImageIcon, perm: "visuals_studio.view" },
  { path: "/admin/users-roles", label: "Users & Roles", icon: Users, perm: "users_roles.view" },
  { path: "/admin/ai", label: "AI Settings", icon: Shield, perm: "ai_settings.view" },
];

const Layout = ({ children }: { children: React.ReactNode }) => {
  const { user, signOut } = useAuth();
  const { isSuperAdmin, hasPermission, canSeeAdminMenu } = useAdminAccess();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const visibleAdminItems = adminItems.filter((i) => isSuperAdmin || hasPermission(i.perm));

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Header */}
      <header className="glass sticky top-0 z-40 border-b border-border/50">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="md:hidden text-muted-foreground hover:text-foreground transition-colors"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <h1
              className="text-xl font-heading font-bold cursor-pointer flex items-center gap-2"
              onClick={() => navigate("/")}
            >
              <span className="bg-gradient-to-r from-primary to-glow-accent bg-clip-text text-transparent">Z-scribe</span>
              <span className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full font-medium">LGCSE</span>
            </h1>
          </div>

          {/* Desktop nav */}
          <nav className="hidden md:flex items-center gap-0.5">
            {navItems.map((item) => {
              const active = location.pathname === item.path;
              return (
                <button
                  key={item.path}
                  onClick={() => navigate(item.path)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all duration-200 ${
                    active
                      ? "bg-primary/15 text-primary glow-primary"
                      : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
                  }`}
                >
                  <item.icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
            {canSeeAdminMenu && visibleAdminItems.length > 0 && (
              <div className="relative group ml-1">
                <button className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-primary/10 text-primary hover:bg-primary/20 transition-all">
                  <Shield className="h-3.5 w-3.5" /> Admin
                </button>
                <div className="absolute right-0 top-full mt-1 w-56 rounded-lg border border-border/50 bg-popover shadow-xl opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-50">
                  {visibleAdminItems.map((item) => (
                    <button key={item.path} onClick={() => navigate(item.path)}
                      className="flex items-center gap-2 w-full px-3 py-2 text-xs hover:bg-secondary/50 text-left">
                      <item.icon className="h-3.5 w-3.5" /> {item.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => { signOut(); navigate("/auth"); }}
              className="text-muted-foreground hover:text-foreground"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Mobile nav */}
        {mobileOpen && (
          <nav className="md:hidden border-t border-border/50 px-4 py-2 space-y-0.5 animate-fade-in">
            {navItems.map((item) => {
              const active = location.pathname === item.path;
              return (
                <button
                  key={item.path}
                  onClick={() => { navigate(item.path); setMobileOpen(false); }}
                  className={`flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                    active
                      ? "bg-primary/15 text-primary"
                      : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
                  }`}
                >
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
            {canSeeAdminMenu && visibleAdminItems.length > 0 && (
              <>
                <div className="px-3 pt-3 pb-1 text-[10px] uppercase tracking-wider text-primary/70 font-semibold">Admin</div>
                {visibleAdminItems.map((item) => (
                  <button key={item.path}
                    onClick={() => { navigate(item.path); setMobileOpen(false); }}
                    className="flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium text-foreground hover:bg-primary/10">
                    <item.icon className="h-4 w-4" /> {item.label}
                  </button>
                ))}
              </>
            )}
          </nav>
        )}
      </header>

      {/* Content */}
      <main className="flex-1 max-w-6xl mx-auto w-full px-4 py-6">
        <div className="animate-fade-in">
          {children}
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-border/50 bg-card/50 py-3 text-center">
        <p className="text-[10px] text-muted-foreground">
        </p>
      </footer>
    </div>
  );
};

export default Layout;
