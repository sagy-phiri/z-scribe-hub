import { App } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { Capacitor, registerPlugin } from "@capacitor/core";

const UPDATE_NOTICE_KEY = "zscribe_app_update_notice";
const UPDATE_NOTICE_EVENT = "zscribe:app-update-notice";
const LATEST_RELEASE_API = "https://api.github.com/repos/sagy-phiri/z-scribe-hub/releases/latest";
export const LATEST_APK_URL =
  "https://github.com/sagy-phiri/z-scribe-hub/releases/latest/download/Z-Scribe.apk";

export interface AppUpdateNotice {
  versionCode: number;
  versionName: string;
}

interface UpdateNotificationsPlugin {
  subscribeToUpdates(): Promise<void>;
}

export const UpdateNotifications =
  registerPlugin<UpdateNotificationsPlugin>("UpdateNotifications");

function publishUpdateNotice(notice: AppUpdateNotice | null): void {
  if (notice) {
    window.localStorage.setItem(UPDATE_NOTICE_KEY, JSON.stringify(notice));
  } else {
    window.localStorage.removeItem(UPDATE_NOTICE_KEY);
  }
  window.dispatchEvent(new Event(UPDATE_NOTICE_EVENT));
}

export function getAppUpdateNotice(): AppUpdateNotice | null {
  const stored = window.localStorage.getItem(UPDATE_NOTICE_KEY);
  if (!stored) return null;

  try {
    const notice: unknown = JSON.parse(stored);
    if (
      typeof notice === "object" &&
      notice !== null &&
      "versionCode" in notice &&
      typeof notice.versionCode === "number" &&
      Number.isInteger(notice.versionCode) &&
      notice.versionCode > 0 &&
      "versionName" in notice &&
      typeof notice.versionName === "string" &&
      notice.versionName.length > 0
    ) {
      return { versionCode: notice.versionCode, versionName: notice.versionName };
    }
  } catch {
    window.localStorage.removeItem(UPDATE_NOTICE_KEY);
  }
  return null;
}

export function subscribeToAppUpdateNotice(listener: () => void): () => void {
  window.addEventListener(UPDATE_NOTICE_EVENT, listener);
  return () => window.removeEventListener(UPDATE_NOTICE_EVENT, listener);
}

export function storeAppUpdateFromPush(data: Record<string, unknown>): void {
  if (data.type !== "app_update") return;
  const versionCode = Number(data.version_code);
  if (!Number.isInteger(versionCode) || versionCode < 1) return;
  publishUpdateNotice({ versionCode, versionName: `1.${versionCode}` });
}

let pendingCheck: Promise<AppUpdateNotice | null> | null = null;

export function checkForAppUpdate(): Promise<AppUpdateNotice | null> {
  if (Capacitor.getPlatform() !== "android") return Promise.resolve(null);
  if (pendingCheck) return pendingCheck;

  pendingCheck = (async () => {
    const appInfo = await App.getInfo();
    const installedVersionCode = Number(appInfo.build);
    if (!Number.isInteger(installedVersionCode)) {
      throw new Error("Could not read the installed Android app version.");
    }

    const response = await fetch(LATEST_RELEASE_API, {
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!response.ok) {
      throw new Error(`Could not check for app updates (HTTP ${response.status}).`);
    }

    const release: unknown = await response.json();
    if (typeof release !== "object" || release === null || !("tag_name" in release)) {
      throw new Error("The latest app release did not include a version tag.");
    }
    const match = /^android-(\d+)$/.exec(String(release.tag_name));
    if (!match) throw new Error("The latest app release has an invalid version tag.");

    const latestVersionCode = Number(match[1]);
    if (latestVersionCode <= installedVersionCode) {
      publishUpdateNotice(null);
      return null;
    }

    const notice = { versionCode: latestVersionCode, versionName: `1.${latestVersionCode}` };
    publishUpdateNotice(notice);
    return notice;
  })().finally(() => {
    pendingCheck = null;
  });

  return pendingCheck;
}

export async function openAppUpdate(): Promise<void> {
  if (Capacitor.getPlatform() !== "android") {
    window.location.assign(LATEST_APK_URL);
    return;
  }
  await Browser.open({ url: LATEST_APK_URL });
}
