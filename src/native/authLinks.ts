import { App } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { Capacitor } from "@capacitor/core";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

export const NATIVE_AUTH_CALLBACK_URL = "com.zscribe.studyhub://auth/callback";
export const NATIVE_PASSWORD_RESET_URL = "com.zscribe.studyhub://reset-password/";

export function getNativeAuthCallbackUrl(nextPath?: string): string {
  const url = new URL(NATIVE_AUTH_CALLBACK_URL);
  if (nextPath?.startsWith("/") && !nextPath.startsWith("//")) {
    url.searchParams.set("next", nextPath);
  }
  return url.toString();
}

export async function handleNativeAuthUrl(rawUrl: string): Promise<boolean> {
  if (Capacitor.getPlatform() !== "android") return false;

  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return false;
  }

  if (url.protocol !== "com.zscribe.studyhub:") return false;
  const isReset = url.hostname === "reset-password" && url.pathname === "/";
  const isCallback = url.hostname === "auth" && url.pathname === "/callback";
  if (!isReset && !isCallback) return false;

  try {
    const tokens = new URLSearchParams(url.hash.slice(1));
    const authError =
      url.searchParams.get("error_description") ||
      url.searchParams.get("error") ||
      tokens.get("error_description");
    if (authError) throw new Error(authError);

    const code = url.searchParams.get("code");
    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) throw error;
    } else {
      const accessToken = tokens.get("access_token");
      const refreshToken = tokens.get("refresh_token");
      if (!accessToken || !refreshToken) {
        throw new Error("The sign-in link is missing its verification details.");
      }
      const { error } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      if (error) throw error;
    }

    void Browser.close().catch((error: unknown) => {
      console.warn("Could not close the authentication browser", error);
    });
    const nextPath = url.searchParams.get("next");
    const destination = isReset
      ? "/reset-password"
      : nextPath?.startsWith("/") && !nextPath.startsWith("//")
        ? nextPath
        : "/";
    window.location.assign(destination);
  } catch (error) {
    console.error("Could not complete Android authentication", error);
    toast.error(error instanceof Error ? error.message : "Could not complete sign-in.");
    window.location.assign("/auth");
  }

  return true;
}

export function registerNativeAuthLinks(): void {
  if (Capacitor.getPlatform() !== "android") return;

  let handledUrl: string | null = null;
  const handle = (url: string) => {
    if (url === handledUrl) return;
    handledUrl = url;
    void handleNativeAuthUrl(url);
  };

  void App.addListener("appUrlOpen", ({ url }) => handle(url)).catch((error: unknown) => {
    console.error("Could not register Android authentication links", error);
  });
  void App.getLaunchUrl().then((launch) => {
    if (launch?.url) handle(launch.url);
  }).catch((error: unknown) => {
    console.error("Could not read the Android launch URL", error);
  });
}
