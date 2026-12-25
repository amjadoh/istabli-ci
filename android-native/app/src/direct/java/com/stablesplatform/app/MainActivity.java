package com.stablesplatform.app;

import android.os.Bundle;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppUpdaterPlugin.class);
        registerPlugin(SessionRenewPlugin.class);
        registerPlugin(PushDetachPlugin.class);
        super.onCreate(savedInstanceState);
        // إسطبلي (الجولة ٢٨): خلفية WebView قبل أول رسم من المورد app_background، وهو كريمي في الفاتح وقهوة في
        // الوضع الليلي (values-night)، فلا يومض الكريمي على جوال داكن. كانت لونًا واحدًا ثابتًا في capacitor.config.ts.
        getBridge().getWebView().setBackgroundColor(ContextCompat.getColor(this, R.color.app_background));
    }
}
