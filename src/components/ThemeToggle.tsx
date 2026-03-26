import { useState, useEffect } from "react";
import { Moon, Sun } from "lucide-react";

const ThemeToggle = () => {
  const [dark, setDark] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("theme") !== "light";
    }
    return true;
  });

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);

  return (
    <button
      onClick={() => setDark(!dark)}
      className="relative h-8 w-8 rounded-lg bg-secondary hover:bg-secondary/80 flex items-center justify-center transition-all hover:glow-primary"
      aria-label="Toggle theme"
    >
      {dark ? (
        <Sun className="h-4 w-4 text-stat-amber" />
      ) : (
        <Moon className="h-4 w-4 text-stat-purple" />
      )}
    </button>
  );
};

export default ThemeToggle;
