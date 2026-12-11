package com.zscribe.studyhub;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.firebase.messaging.FirebaseMessaging;

@CapacitorPlugin(name = "UpdateNotifications")
public class UpdateNotificationsPlugin extends Plugin {

    @PluginMethod
    public void subscribeToUpdates(PluginCall call) {
        FirebaseMessaging.getInstance()
            .subscribeToTopic("zscribe-app-updates")
            .addOnCompleteListener(task -> {
                if (!task.isSuccessful()) {
                    call.reject("Could not subscribe to app update notifications", task.getException());
                    return;
                }
                call.resolve();
            });
    }
}
