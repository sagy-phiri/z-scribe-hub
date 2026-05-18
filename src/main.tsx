import { createRoot } from "react-dom/client";
import { HelmetProvider } from "react-helmet-async";
import App from "./App.tsx";
import "./index.css";
import { colorThemes, applyColorTheme } from "./hooks/useColorTheme";

// Initialize theme before render to prevent flash
const savedTheme = localStorage.getItem("theme");
if (savedTheme !== "light") {
  document.documentElement.classList.add("dark");
}
const savedColor = localStorage.getItem("z-color-theme") || "default";
const initialColor = colorThemes.find((t) => t.id === savedColor) || colorThemes[0];
applyColorTheme(initialColor);

createRoot(document.getElementById("root")!).render(
  <HelmetProvider>
    <App />
  </HelmetProvider>,
);
