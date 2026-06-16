import { useNavigate, useLocation } from "react-router-dom";
import { BookOpen, Target, NotebookPen, BarChart3 } from "lucide-react";

const items = [
  { label: "Learn", icon: BookOpen, path: "/subjects" },
  { label: "Practice", icon: Target, path: "/subjects?mode=practice" },
  { label: "Notes", icon: NotebookPen, path: "/subjects?mode=notes" },
  { label: "Progress", icon: BarChart3, path: "/progress" },
];

const BottomNav = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  return (
    <nav
      className="fixed bottom-0 inset-x-0 z-40 bg-card/95 backdrop-blur-xl border-t border-border/60 pb-[env(safe-area-inset-bottom)]"
      aria-label="Primary"
    >
      <ul className="max-w-xl mx-auto grid grid-cols-4">
        {items.map((it) => {
          const active = pathname.startsWith(it.path.split("?")[0]);
          return (
            <li key={it.label}>
              <button
                onClick={() => navigate(it.path)}
                className={`w-full flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium transition-colors ${
                  active ? "text-primary" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <it.icon
                  className="h-[22px] w-[22px]"
                  strokeWidth={active ? 2.25 : 1.75}
                  aria-hidden
                />
                <span>{it.label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};

export default BottomNav;
