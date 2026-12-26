package com.stablesplatform.app;

import android.content.pm.ApplicationInfo;
import android.os.Bundle;
import androidx.annotation.NonNull;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.NoCredentialException;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.libraries.identity.googleid.GetGoogleIdOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import java.util.concurrent.Executors;

/**
 * الدخول بالبصمة: (١) تأكيد صاحب الجهاز ببصمته أو وجهه (أو قفل الشاشة بديلاً)، (٢) طلب رمز هوية Google
 * من حساب سبق أن دخل هذا التطبيق، بأقل واجهة يسمح بها النظام (الاختيار التلقائي).
 * لا يُخزَّن هنا أي رمز ولا كلمة سر، والدخول نفسه يتم في الواجهة برمز Google جديد عند Firebase.
 */
@CapacitorPlugin(name = "SessionRenew")
public class SessionRenewPlugin extends Plugin {
    private static final int PROMPT = BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL;

    /** هل في الجهاز بصمة أو وجه مسجّل؟ وهل هذه نسخة تجربة (debug)؟ */
    @PluginMethod
    public void status(PluginCall call) {
        JSObject result = new JSObject();
        result.put("biometric", BiometricManager.from(getContext()).canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK)
                == BiometricManager.BIOMETRIC_SUCCESS);
        result.put("debuggable", (getContext().getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        call.resolve(result);
    }

    /** نافذة التأكيد بالبصمة. تُرفض بالرمز cancelled إن أُلغيت، و unavailable إن لم تتوفر. */
    @PluginMethod
    public void confirm(PluginCall call) {
        String title = call.getString("title", "تأكيد الهوية");
        String subtitle = call.getString("subtitle");
        if (BiometricManager.from(getContext()).canAuthenticate(PROMPT) != BiometricManager.BIOMETRIC_SUCCESS) {
            call.reject("Biometric unavailable", "unavailable");
            return;
        }
        getActivity().runOnUiThread(() -> {
            try {
                BiometricPrompt prompt = new BiometricPrompt(getActivity(), ContextCompat.getMainExecutor(getContext()),
                        new BiometricPrompt.AuthenticationCallback() {
                            @Override
                            public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                                call.resolve();
                            }
                            @Override
                            public void onAuthenticationError(int code, @NonNull CharSequence text) {
                                boolean cancelled = code == BiometricPrompt.ERROR_USER_CANCELED || code == BiometricPrompt.ERROR_NEGATIVE_BUTTON
                                        || code == BiometricPrompt.ERROR_CANCELED || code == BiometricPrompt.ERROR_TIMEOUT;
                                boolean missing = code == BiometricPrompt.ERROR_NO_BIOMETRICS || code == BiometricPrompt.ERROR_HW_NOT_PRESENT
                                        || code == BiometricPrompt.ERROR_HW_UNAVAILABLE || code == BiometricPrompt.ERROR_NO_DEVICE_CREDENTIAL;
                                call.reject("Biometric error " + code, cancelled ? "cancelled" : missing ? "unavailable" : "failed");
                            }
                            // onAuthenticationFailed: بصمة غير مطابقة؛ النافذة تبقى مفتوحة ليحاول مرة أخرى.
                        });
                BiometricPrompt.PromptInfo.Builder info = new BiometricPrompt.PromptInfo.Builder()
                        .setTitle(title)
                        .setAllowedAuthenticators(PROMPT)
                        .setConfirmationRequired(false);
                if (subtitle != null && !subtitle.isEmpty()) info.setSubtitle(subtitle);
                prompt.authenticate(info.build());
            } catch (Exception e) {
                call.reject("Biometric prompt failed", "failed", e);
            }
        });
    }

    /**
     * رمز هوية Google دون نافذة اختيار إن أمكن: حسابات سبق أن دخلت هذا التطبيق فقط، مع الاختيار التلقائي.
     * يُرفض بالرمز no-credential إن لم يجد النظام حساباً كهذا (فتُفتح نافذة Google العادية من الواجهة)، و cancelled إن أُلغي.
     */
    @PluginMethod
    public void googleIdToken(PluginCall call) {
        // المعرّف يولّده google-services.json؛ التطبيق يُبنى بدونه أيضاً، فيُقرأ وقت التشغيل.
        int id = getContext().getResources().getIdentifier("default_web_client_id", "string", getContext().getPackageName());
        if (id == 0) {
            call.reject("Google sign-in is not configured", "failed");
            return;
        }
        try {
            GetGoogleIdOption option = new GetGoogleIdOption.Builder()
                    .setServerClientId(getContext().getString(id))
                    .setFilterByAuthorizedAccounts(true)
                    .setAutoSelectEnabled(true)
                    .build();
            GetCredentialRequest request = new GetCredentialRequest.Builder().addCredentialOption(option).build();
            CredentialManager.create(getActivity()).getCredentialAsync(getActivity(), request, null, Executors.newSingleThreadExecutor(),
                    new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                        @Override
                        public void onResult(GetCredentialResponse response) {
                            try {
                                Credential credential = response.getCredential();
                                if (!GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType())) {
                                    call.reject("Unexpected credential", "failed");
                                    return;
                                }
                                Bundle data = credential.getData();
                                JSObject result = new JSObject();
                                result.put("idToken", GoogleIdTokenCredential.createFrom(data).getIdToken());
                                call.resolve(result);
                            } catch (Exception e) {
                                call.reject("Invalid Google credential", "failed", e);
                            }
                        }
                        @Override
                        public void onError(@NonNull GetCredentialException e) {
                            call.reject("Google credential unavailable",
                                    e instanceof GetCredentialCancellationException ? "cancelled"
                                            : e instanceof NoCredentialException ? "no-credential" : "failed", e);
                        }
                    });
        } catch (Exception e) {
            call.reject("Google credential request failed", "failed", e);
        }
    }
}
