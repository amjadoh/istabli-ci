package com.stablesplatform.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.OutputStream;

/**
 * تطبيق إسطبلي على أندرويد: يفتح نسخة الويب داخل التطبيق.
 * الرابط يُحفظ في الجهاز؛ وإذا تعذر فتحه (مثل تغيّر رابط العرض المؤقت) تظهر صفحة بداية
 * فيها خانة للرابط الجديد. ملفات التصدير تُحفظ في «التنزيلات»، وصور الخيل تُختار من الجهاز.
 */
public class MainActivity extends Activity {
    private static final String PREFS = "istabli";
    private static final String KEY_URL = "appUrl";
    private static final String LAUNCHER = "file:///android_asset/launcher.html";
    private static final int FILE_REQUEST = 41;
    private static final String VERSION = "0.1.0";

    private WebView web;
    private ValueCallback<Uri[]> fileCallback;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        setContentView(web);

        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setUserAgentString(settings.getUserAgentString() + " IstabliAndroid/" + VERSION);

        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(web, true);

        web.addJavascriptInterface(new Shell(), "IstabliShell");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        web.setDownloadListener((url, agent, disposition, mime, length) -> {
            // روابط blob يلتقطها الكود المحقون (انظر PATCH)؛ هنا الروابط العادية فقط.
            if (url.startsWith("http")) openExternal(Uri.parse(url));
        });

        if (state != null) web.restoreState(state);
        else openLauncher(null);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }

    private SharedPreferences prefs() {
        return getSharedPreferences(PREFS, MODE_PRIVATE);
    }

    private String savedUrl() {
        return prefs().getString(KEY_URL, "");
    }

    private void openLauncher(String problem) {
        String url = LAUNCHER;
        if (problem != null) url += "#problem=" + Uri.encode(problem);
        web.loadUrl(url);
    }

    /** يقبل رابط https فقط، ويحفظ أصله (بدون المسار) ليُفتح منه التطبيق دائماً. */
    private static String origin(String raw) {
        if (raw == null) return null;
        Uri uri = Uri.parse(raw.trim());
        if (!"https".equals(uri.getScheme()) || uri.getHost() == null || uri.getHost().isEmpty()) return null;
        return "https://" + uri.getHost() + (uri.getPort() > 0 ? ":" + uri.getPort() : "");
    }

    private boolean isAppHost(Uri uri) {
        String saved = savedUrl();
        if (saved.isEmpty() || uri.getHost() == null) return false;
        Uri base = Uri.parse(saved);
        return uri.getHost().equals(base.getHost()) && uri.getPort() == base.getPort();
    }

    private void openExternal(Uri uri) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "لا يوجد تطبيق يفتح هذا الرابط", Toast.LENGTH_SHORT).show();
        }
    }

    /** يحوّل تنزيلات blob (ملفات Excel وPDF من التطبيق) إلى حفظ في «التنزيلات» عبر الجسر. */
    private static final String PATCH =
        "(function(){if(window.__istabliShellPatched||!window.IstabliShell)return;window.__istabliShellPatched=true;"
        + "var click=HTMLAnchorElement.prototype.click;"
        + "HTMLAnchorElement.prototype.click=function(){var h=this.href||'';"
        + "if(h.indexOf('blob:')===0){var n=this.download||'istabli-file';"
        + "fetch(h).then(function(r){return r.blob();}).then(function(b){var f=new FileReader();"
        + "f.onload=function(){IstabliShell.saveFile(String(f.result).split(',')[1],n,b.type||'application/octet-stream');};"
        + "f.readAsDataURL(b);}).catch(function(){IstabliShell.toast('تعذر حفظ الملف');});return;}"
        + "return click.apply(this,arguments);};})();";

    private class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            String scheme = uri.getScheme() == null ? "" : uri.getScheme();
            if (scheme.equals("file")) return false;
            if ((scheme.equals("https") || scheme.equals("http")) && isAppHost(uri)) return false;
            openExternal(uri); // واتساب، الاتصال، الخرائط وغيرها تفتح في تطبيقاتها
            return true;
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            if (url != null && url.startsWith("https")) view.evaluateJavascript(PATCH, null);
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame() && !request.getUrl().toString().startsWith("file"))
                openLauncher("ما قدرنا نوصل للرابط. تأكد من الإنترنت أو الصق الرابط الجديد.");
        }

        @Override
        public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
            // 502/530: النفق المؤقت انتهى (تغيّر رابط العرض).
            if (request.isForMainFrame() && response.getStatusCode() >= 500)
                openLauncher("الرابط ما عاد يشتغل؛ غالباً تغيّر رابط العرض. الصق الرابط الجديد.");
        }
    }

    private class Chrome extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (fileCallback != null) fileCallback.onReceiveValue(null);
            fileCallback = callback;
            Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
            pick.addCategory(Intent.CATEGORY_OPENABLE);
            String[] types = params.getAcceptTypes();
            pick.setType(types != null && types.length == 1 && !types[0].isEmpty() ? types[0] : "*/*");
            if (types != null && types.length > 1) pick.putExtra(Intent.EXTRA_MIME_TYPES, types);
            try {
                startActivityForResult(Intent.createChooser(pick, "اختر ملفاً"), FILE_REQUEST);
            } catch (ActivityNotFoundException e) {
                fileCallback = null;
                return false;
            }
            return true;
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != FILE_REQUEST || fileCallback == null) return;
        Uri[] picked = null;
        if (result == RESULT_OK && data != null) {
            if (data.getClipData() != null) {
                picked = new Uri[data.getClipData().getItemCount()];
                for (int i = 0; i < picked.length; i++) picked[i] = data.getClipData().getItemAt(i).getUri();
            } else if (data.getData() != null) picked = new Uri[]{data.getData()};
        }
        fileCallback.onReceiveValue(picked);
        fileCallback = null;
    }

    /** ما تستدعيه صفحة البداية وصفحات التطبيق. */
    private class Shell {
        @JavascriptInterface
        public String getSavedUrl() {
            return savedUrl();
        }

        /** رابط العرض وقت بناء التطبيق (يكتبه scripts/android-apk.mjs في default-url.txt). */
        @JavascriptInterface
        public String getDefaultUrl() {
            try (java.io.InputStream in = getAssets().open("default-url.txt")) {
                byte[] buffer = new byte[512];
                int n = in.read(buffer);
                return n > 0 ? new String(buffer, 0, n, java.nio.charset.StandardCharsets.UTF_8).trim() : "";
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public boolean open(String raw) {
            String url = origin(raw);
            if (url == null) return false;
            prefs().edit().putString(KEY_URL, url).apply();
            runOnUiThread(() -> web.loadUrl(url + "/"));
            return true;
        }

        @JavascriptInterface
        public void toast(String text) {
            runOnUiThread(() -> Toast.makeText(MainActivity.this, text, Toast.LENGTH_SHORT).show());
        }

        @JavascriptInterface
        public void saveFile(String base64, String name, String mime) {
            try {
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, name);
                values.put(MediaStore.Downloads.MIME_TYPE, mime);
                ContentResolver resolver = getContentResolver();
                Uri target = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (target == null) throw new IllegalStateException("no target");
                try (OutputStream out = resolver.openOutputStream(target)) {
                    if (out == null) throw new IllegalStateException("no stream");
                    out.write(bytes);
                }
                runOnUiThread(() -> {
                    Toast.makeText(MainActivity.this, "حُفظ في التنزيلات: " + name, Toast.LENGTH_LONG).show();
                    Intent view = new Intent(Intent.ACTION_VIEW);
                    view.setDataAndType(target, mime);
                    view.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    try {
                        startActivity(view);
                    } catch (ActivityNotFoundException ignored) {
                        // الملف محفوظ في التنزيلات حتى لو لم يوجد تطبيق يفتحه.
                    }
                });
            } catch (Exception e) {
                toast("تعذر حفظ الملف");
            }
        }
    }
}
