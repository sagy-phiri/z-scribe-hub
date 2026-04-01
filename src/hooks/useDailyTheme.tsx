import { useEffect } from "react";

// 7 daily palettes that rotate throughout the week
const dailyPalettes = [
  { name: "Nebula", primary: "250 85% 65%", accent: "190 80% 50%", glow: "270 80% 65%", particle: "250 90% 70%" },
  { name: "Aurora", primary: "160 70% 50%", accent: "200 85% 55%", glow: "140 80% 60%", particle: "180 85% 55%" },
  { name: "Ember", primary: "15 90% 55%", accent: "35 95% 55%", glow: "5 85% 60%", particle: "25 90% 60%" },
  { name: "Cyber", primary: "280 75% 60%", accent: "320 80% 55%", glow: "300 80% 65%", particle: "290 85% 60%" },
  { name: "Ocean", primary: "210 90% 55%", accent: "185 80% 50%", glow: "220 85% 60%", particle: "200 85% 55%" },
  { name: "Solar", primary: "45 95% 55%", accent: "30 90% 50%", glow: "50 90% 60%", particle: "40 95% 60%" },
  { name: "Prism", primary: "340 80% 60%", accent: "200 80% 55%", glow: "320 75% 65%", particle: "0 80% 60%" },
];

export const useDailyTheme = () => {
  const dayIndex = Math.floor(Date.now() / 86400000) % dailyPalettes.length;
  const palette = dailyPalettes[dayIndex];

  useEffect(() => {
    const root = document.documentElement;

    // Only override accent/glow colors, keep base theme intact
    root.style.setProperty("--glow-primary", palette.glow);
    root.style.setProperty("--glow-accent", palette.accent);
    root.style.setProperty("--glow-purple", palette.particle);

    // Set daily accent for the hub
    root.style.setProperty("--daily-primary", palette.primary);
    root.style.setProperty("--daily-accent", palette.accent);
    root.style.setProperty("--daily-glow", palette.glow);
    root.style.setProperty("--daily-particle", palette.particle);

    return () => {
      root.style.removeProperty("--daily-primary");
      root.style.removeProperty("--daily-accent");
      root.style.removeProperty("--daily-glow");
      root.style.removeProperty("--daily-particle");
    };
  }, [palette]);

  return { palette, paletteName: palette.name };
};
