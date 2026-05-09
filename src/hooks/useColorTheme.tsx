import { useEffect, useState, useCallback } from "react";

export type ColorTheme = {
  id: string;
  name: string;
  primary: string; // HSL values "H S% L%"
  accent: string;
  glow: string;
};

export const colorThemes: ColorTheme[] = [
  { id: "default", name: "Nebula (Default)", primary: "250 85% 65%", accent: "190 80% 50%", glow: "270 80% 65%" },
  { id: "ocean", name: "Ocean", primary: "210 90% 60%", accent: "185 80% 55%", glow: "220 85% 65%" },
  { id: "ember", name: "Ember", primary: "15 90% 60%", accent: "35 95% 60%", glow: "5 85% 65%" },
  { id: "forest", name: "Forest", primary: "150 70% 50%", accent: "180 75% 50%", glow: "140 80% 60%" },
  { id: "sunset", name: "Sunset", primary: "340 85% 65%", accent: "30 95% 60%", glow: "320 80% 65%" },
  { id: "cyber", name: "Cyber", primary: "280 80% 65%", accent: "320 85% 60%", glow: "300 85% 70%" },
  { id: "solar", name: "Solar", primary: "45 95% 60%", accent: "25 90% 55%", glow: "50 95% 65%" },
  { id: "rose", name: "Rose Gold", primary: "350 75% 65%", accent: "20 85% 65%", glow: "340 75% 70%" },
  { id: "mint", name: "Mint", primary: "165 75% 55%", accent: "190 80% 55%", glow: "160 80% 65%" },
  { id: "royal", name: "Royal Purple", primary: "265 75% 55%", accent: "240 80% 60%", glow: "275 80% 65%" },
  { id: "crimson", name: "Crimson", primary: "0 75% 55%", accent: "20 85% 55%", glow: "350 80% 65%" },
  { id: "monochrome", name: "Monochrome", primary: "220 10% 55%", accent: "220 10% 70%", glow: "220 15% 75%" },
];

const STORAGE_KEY = "z-color-theme";

export const applyColorTheme = (theme: ColorTheme) => {
  const root = document.documentElement;
  root.style.setProperty("--primary", theme.primary);
  root.style.setProperty("--ring", theme.primary);
  root.style.setProperty("--sidebar-primary", theme.primary);
  root.style.setProperty("--sidebar-ring", theme.primary);
  root.style.setProperty("--accent", theme.accent);
  root.style.setProperty("--glow-primary", theme.glow);
  root.style.setProperty("--glow-accent", theme.accent);
};

export const useColorTheme = () => {
  const [themeId, setThemeId] = useState<string>(() => {
    if (typeof window === "undefined") return "default";
    return localStorage.getItem(STORAGE_KEY) || "default";
  });

  const theme = colorThemes.find((t) => t.id === themeId) || colorThemes[0];

  useEffect(() => {
    applyColorTheme(theme);
    localStorage.setItem(STORAGE_KEY, theme.id);
  }, [theme]);

  const setTheme = useCallback((id: string) => setThemeId(id), []);

  return { theme, themes: colorThemes, setTheme };
};
