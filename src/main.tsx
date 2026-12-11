import { App as NativeApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { createRoot } from "react-dom/client";
import { HelmetProvider } from "react-helmet-async";
import App from "./App.tsx";
import NativeUpdateNotifications from "./components/NativeUpdateNotifications";
import { registerNativeAuthLinks } from "./native/authLinks";
import "./index.css";
import { colorThemes, applyColorTheme } from "./hooks/useColorTheme";

if (Capacitor.getPlatform() === "android") {
  registerNativeAuthLinks();
  void NativeApp.addListener("backButton", ({ canGoBack }) => {
    if (canGoBack) {
      window.history.back();
      return;
    }

    void NativeApp.exitApp().catch((error: unknown) => {
      console.error("Could not close the Android app", error);
    });
  }).catch((error: unknown) => {
    console.error("Could not register the Android back button", error);
  });
}

// Initialize theme before render to prevent flash
const savedTheme = localStorage.getItem("theme");
if (savedTheme !== "light") {
  document.documentElement.classList.add("dark");
}
const savedColor = localStorage.getItem("z-color-theme") || "default";
const initialColor = colorThemes.find((t) => t.id === savedColor) || colorThemes[0];
applyColorTheme(initialColor);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch((error) => {
      console.warn("Offline setup unavailable", error);
    });
  });
}

createRoot(document.getElementById("root")!).render(
  <HelmetProvider>
    <>
      <NativeUpdateNotifications />
      <App />
    </>
  </HelmetProvider>,
);

window.requestAnimationFrame(() => {
  const bootstrapLoader = document.getElementById("bootstrap-loader");
  bootstrapLoader?.classList.add("is-ready");
  window.setTimeout(() => bootstrapLoader?.remove(), 220);
});
