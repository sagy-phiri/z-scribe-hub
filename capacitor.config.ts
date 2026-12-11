import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.zscribe.studyhub",
  appName: "Z-Scribe",
  webDir: "dist",
  bundledWebRuntime: false,
  server: {
    url: "https://zscribe.app",
    cleartext: false,
  },
  android: {
    allowMixedContent: false,
  },
};

export default config;
