package com.stablesplatform.app;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.firebase.messaging.FirebaseMessaging;

/**
 * إلغاء رمز إشعارات الجهاز وانتظار نتيجته. إضافة الإشعارات (PushNotifications.unregister) ترد بالنجاح قبل أن يُحذف
 * الرمز، فبلا اتصال كان الحذف يضيع بصمت، ومع تسجيل بعده مباشرة كان يُسجَّل رمز على وشك الحذف (D-133).
 */
@CapacitorPlugin(name = "PushDetach")
public class PushDetachPlugin extends Plugin {
    @PluginMethod
    public void unregister(PluginCall call) {
        FirebaseMessaging messaging = FirebaseMessaging.getInstance();
        messaging.setAutoInitEnabled(false);
        messaging.deleteToken().addOnCompleteListener((task) -> {
            if (task.isSuccessful()) call.resolve();
            else call.reject("Push token was not deleted", "not-deleted", task.getException());
        });
    }
}
