import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { externalDatabaseDefines } from "./config/databaseDeployment";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  // Keep generated credentials untouched; this deployment uses Personal database.
  define: externalDatabaseDefines(),
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [react(), mode === "development" && componentTagger()].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom", "@tanstack/react-query"],
          three: ["three", "@react-three/fiber", "@react-three/drei"],
          katex: ["katex"],
          motion: ["framer-motion"],
          charts: ["recharts"],
          pdf: ["pdfjs-dist"],
        },
      },
    },
  },
}));
