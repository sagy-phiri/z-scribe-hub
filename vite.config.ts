import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { resolveCloudPublicKey } from "./config/cloudPublicKey";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  // Keep the generated client untouched while supplying its public-key fallback.
  define: {
    'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(resolveCloudPublicKey(loadEnv(mode, process.cwd(), 'VITE_'))),
  },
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
}));
