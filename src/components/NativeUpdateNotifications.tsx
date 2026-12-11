import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { toast } from "sonner";
import { UpdateNotifications } from "@/native/updateNotifications";

const NativeUpdateNotifications = () => {
  useEffect(() => {
    if (Capacitor.getPlatform() !== "android") return;

    let active = true;
    const listeners: Array<{ remove: () => Promise<void> }> = [];
    const setup = async () => {
      listeners.push(
        await PushNotifications.addListener("registration", () => {
          void UpdateNotifications.subscribeToUpdates().catch((error: unknown) => {
            console.error("Could not subscribe to app update notifications", error);
          });
        }),
      );
      listeners.push(
        await PushNotifications.addListener("registrationError", (error) => {
          console.error("Could not register for app update notifications", error);
        }),
      );
      listeners.push(
        await PushNotifications.addListener("pushNotificationReceived", (notification) => {
          toast.info(notification.title || "Z-Scribe has an update", {
            description: notification.body,
            action: {
              label: "Refresh",
              onClick: () => window.location.reload(),
            },
          });
        }),
      );
      listeners.push(
        await PushNotifications.addListener("pushNotificationActionPerformed", () => {
          window.location.reload();
        }),
      );

      const currentPermission = await PushNotifications.checkPermissions();
      const permission =
        currentPermission.receive === "prompt" ||
        currentPermission.receive === "prompt-with-rationale"
          ? await PushNotifications.requestPermissions()
          : currentPermission;
      if (active && permission.receive === "granted") {
        await PushNotifications.register();
      }
    };

    void setup().catch((error: unknown) => {
      console.error("Could not initialize app update notifications", error);
    });

    return () => {
      active = false;
      for (const listener of listeners) {
        void listener.remove().catch((error: unknown) => {
          console.error("Could not remove app update notification listener", error);
        });
      }
    };
  }, []);

  return null;
};

export default NativeUpdateNotifications;
