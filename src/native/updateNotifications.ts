import { registerPlugin } from "@capacitor/core";

interface UpdateNotificationsPlugin {
  subscribeToUpdates(): Promise<void>;
}

export const UpdateNotifications =
  registerPlugin<UpdateNotificationsPlugin>("UpdateNotifications");
