import { Browser } from "@capacitor/browser";
import { Capacitor, registerPlugin } from "@capacitor/core";

export const LATEST_APK_URL =
  "https://github.com/sagy-phiri/z-scribe-hub/releases/latest/download/Z-Scribe.apk";

interface UpdateNotificationsPlugin {
  subscribeToUpdates(): Promise<void>;
}

export const UpdateNotifications =
  registerPlugin<UpdateNotificationsPlugin>("UpdateNotifications");

export async function openAppUpdate(): Promise<void> {
  if (Capacitor.getPlatform() !== "android") {
    window.location.assign(LATEST_APK_URL);
    return;
  }
  await Browser.open({ url: LATEST_APK_URL });
}
