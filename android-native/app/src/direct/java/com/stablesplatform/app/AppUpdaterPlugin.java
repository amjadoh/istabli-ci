package com.stablesplatform.app;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

/**
 * تحديث التطبيق من داخله (تنزيل APK وتثبيته). لا يُقبل إلا عنوان https على موقعنا (BuildConfig.UPDATE_HOST)،
 * وملف يطابق البصمة والحجم المعلنين، بنفس اسم الحزمة، برقم إصدار أحدث، وبتوقيع التطبيق المثبت نفسه.
 */
@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {
    private static final String TAG = "IstabliUpdater";
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final ScheduledExecutorService deadlines = Executors.newSingleThreadScheduledExecutor();
    private final AtomicBoolean downloading = new AtomicBoolean(false);
    private volatile Target release;

    private static final class Target {
        final String url, sha256, versionName; final long size; final int versionCode;
        Target(String url, String sha256, long size, int versionCode, String versionName) {
            this.url = url; this.sha256 = sha256; this.size = size; this.versionCode = versionCode; this.versionName = versionName;
        }
    }

    private File apk() { return new File(getContext().getCacheDir(), "istabli-update.apk"); }
    private URL checked(String address) throws Exception {
        URL url = new URL(address);
        if (!UpdatePolicy.httpsUrl(url.getProtocol(), url.getHost(), url.getPort(), url.getUserInfo())
                || !BuildConfig.UPDATE_HOST.equals(url.getHost())) throw new IOException("Invalid update host");
        return url;
    }
    private HttpURLConnection open(String address, int connectTimeout, int readTimeout,
            AtomicReference<HttpURLConnection> connection) throws Exception {
        HttpURLConnection c = (HttpURLConnection) checked(address).openConnection();
        if (connection != null) connection.set(c);
        c.setInstanceFollowRedirects(false);
        c.setConnectTimeout(connectTimeout);
        c.setReadTimeout(readTimeout);
        c.setUseCaches(false);
        if (c.getResponseCode() != 200) { c.disconnect(); throw new IOException("Update unavailable"); }
        return c;
    }
    private long code(PackageInfo info) {
        return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
    }
    private PackageInfo self(int flags) throws Exception {
        return getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), flags);
    }
    private String hex(byte[] bytes) {
        StringBuilder out = new StringBuilder();
        for (byte b : bytes) out.append(String.format("%02x", b & 255));
        return out.toString();
    }
    @SuppressWarnings("deprecation")
    private Set<String> signers(PackageInfo info) throws Exception {
        Signature[] list = null;
        if (Build.VERSION.SDK_INT >= 28 && info.signingInfo != null) list = info.signingInfo.getApkContentsSigners();
        if (list == null) list = info.signatures;
        Set<String> out = new HashSet<>();
        if (list != null) for (Signature s : list) out.add(hex(MessageDigest.getInstance("SHA-256").digest(s.toByteArray())));
        return out;
    }
    @SuppressWarnings("deprecation")
    private void verify(File file, Target t) throws Exception {
        if (file.length() != t.size) throw new IOException("Incomplete update");
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(file)) {
            byte[] buffer = new byte[65536]; int n;
            while ((n = in.read(buffer)) != -1) digest.update(buffer, 0, n);
        }
        if (!hex(digest.digest()).equals(t.sha256)) throw new IOException("Invalid update checksum");
        PackageManager pm = getContext().getPackageManager();
        PackageInfo archive = null;
        if (Build.VERSION.SDK_INT >= 28) archive = pm.getPackageArchiveInfo(file.getAbsolutePath(), PackageManager.GET_SIGNING_CERTIFICATES);
        // بعض إصدارات أندرويد لا تعيد توقيع ملف غير مثبت بالطريقة الحديثة؛ تُجرَّب الطريقة القديمة.
        if (archive == null || signers(archive).isEmpty()) {
            PackageInfo legacy = pm.getPackageArchiveInfo(file.getAbsolutePath(), PackageManager.GET_SIGNATURES);
            if (legacy != null) archive = legacy;
        }
        if (archive == null || !archive.packageName.equals(getContext().getPackageName())
                || code(archive) != t.versionCode || code(archive) <= code(self(0))
                || !t.versionName.equals(archive.versionName)) throw new IOException("Wrong update package");
        // التوقيع: إن قُرئ من الملف وجب أن يطابق توقيع التطبيق المثبت (وأندرويد نفسه يرفض تحديثاً بتوقيع مختلف).
        Set<String> incoming = signers(archive);
        if (!incoming.isEmpty()) {
            Set<String> mine = signers(self(Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES));
            if (!incoming.equals(mine)) throw new IOException("Wrong update signer");
        }
    }
    private boolean ready(Target t) {
        try { verify(apk(), t); return true; } catch (Exception ignored) { return false; }
    }

    /** الإصدار المثبت فعلاً على الجهاز. */
    @PluginMethod
    public void info(PluginCall call) {
        try {
            PackageInfo info = self(0);
            JSObject result = new JSObject();
            result.put("packageId", getContext().getPackageName());
            result.put("versionCode", code(info));
            result.put("versionName", info.versionName);
            call.resolve(result);
        } catch (Exception e) { call.reject("تعذرت قراءة إصدار التطبيق."); }
    }

    /** نص وصف آخر إصدار من موقعنا. الواجهة تفحصه (src/update-manifest.ts). */
    @PluginMethod
    public void manifest(PluginCall call) {
        final String address = call.getString("url", "");
        // طلب الوصف الصغير له مهلة كلية تحدّ أيضاً تعطل الاتصال والبيانات البطيئة.
        AtomicBoolean settled = new AtomicBoolean(false);
        AtomicReference<HttpURLConnection> connection = new AtomicReference<>();
        ScheduledFuture<?> deadline = deadlines.schedule(() -> {
            if (!settled.compareAndSet(false, true)) return;
            call.reject("تعذر التحقق من التحديث. تحقق من الاتصال بالإنترنت ثم أعد المحاولة.");
            HttpURLConnection current = connection.get();
            if (current != null) current.disconnect();
        }, UpdatePolicy.METADATA_TOTAL_TIMEOUT_MS, TimeUnit.MILLISECONDS);
        worker.execute(() -> {
            try {
                if (settled.get()) return;
                HttpURLConnection c = open(address, UpdatePolicy.METADATA_CONNECT_TIMEOUT_MS, UpdatePolicy.METADATA_READ_TIMEOUT_MS, connection);
                ByteArrayOutputStream buffer = new ByteArrayOutputStream();
                try (InputStream in = c.getInputStream()) {
                    byte[] bytes = new byte[4096]; int n;
                    while ((n = in.read(bytes)) != -1) {
                        buffer.write(bytes, 0, n);
                        if (buffer.size() > UpdatePolicy.METADATA_MAX_BYTES) throw new IOException("Metadata too large");
                    }
                }
                JSObject result = new JSObject();
                result.put("text", buffer.toString("UTF-8"));
                if (settled.compareAndSet(false, true)) call.resolve(result);
            } catch (Exception e) {
                android.util.Log.w(TAG, "Update metadata check failed", e);
                if (settled.compareAndSet(false, true))
                    call.reject("تعذر التحقق من التحديث. تحقق من الاتصال بالإنترنت ثم أعد المحاولة.");
            } finally {
                deadline.cancel(false);
                HttpURLConnection current = connection.get();
                if (current != null) current.disconnect();
            }
        });
    }

    @PluginMethod
    public void download(PluginCall call) {
        if (!downloading.compareAndSet(false, true)) { call.reject("التنزيل جارٍ الآن."); return; }
        worker.execute(() -> {
            HttpURLConnection c = null;
            File partial = new File(getContext().getCacheDir(), "istabli-update.part");
            try {
                String address = call.getString("url", "");
                Integer versionCode = call.getInt("versionCode");
                Double declared = call.getDouble("size");
                if (versionCode == null || declared == null) throw new IOException("Invalid update metadata");
                Target target = new Target(address, call.getString("sha256", ""), declared.longValue(), versionCode, call.getString("versionName", ""));
                if (!UpdatePolicy.valid(BuildConfig.UPDATE_HOST, checked(address).getHost(), target.versionCode, code(self(0)),
                        target.versionName, target.sha256, target.size)) throw new IOException("Invalid update metadata");
                if (!ready(target)) {
                    c = open(target.url, 15000, 30000, null);
                    long count = 0; int last = -1;
                    try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(partial)) {
                        byte[] buffer = new byte[65536]; int n;
                        while ((n = in.read(buffer)) != -1) {
                            count += n;
                            if (count > target.size) throw new IOException("Update too large");
                            out.write(buffer, 0, n);
                            int percent = (int) (count * 100 / target.size);
                            if (last != percent) {
                                last = percent; JSObject progress = new JSObject(); progress.put("percent", percent);
                                notifyListeners("progress", progress);
                            }
                        }
                    }
                    verify(partial, target);
                    if (apk().exists() && !apk().delete()) throw new IOException("Cache busy");
                    if (!partial.renameTo(apk())) throw new IOException("Cache unavailable");
                }
                release = target;
                call.resolve();
            } catch (Exception e) {
                android.util.Log.w(TAG, "Update download failed", e);
                call.reject("تعذر تنزيل التحديث أو التحقق منه. أعد المحاولة.");
            } finally { partial.delete(); downloading.set(false); if (c != null) c.disconnect(); }
        });
    }

    @PluginMethod
    public void install(PluginCall call) {
        worker.execute(() -> {
            try {
                Target target = release;
                if (target == null) throw new IOException("Download first");
                verify(apk(), target);
                getActivity().runOnUiThread(() -> {
                    try {
                        if (Build.VERSION.SDK_INT >= 26 && !getContext().getPackageManager().canRequestPackageInstalls()) {
                            getActivity().startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                    Uri.parse("package:" + getContext().getPackageName())));
                            JSObject result = new JSObject(); result.put("permissionRequired", true); call.resolve(result);
                            return;
                        }
                        Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", apk());
                        Intent intent = new Intent(Intent.ACTION_VIEW);
                        intent.setDataAndType(uri, "application/vnd.android.package-archive");
                        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        getActivity().startActivity(intent);
                        JSObject result = new JSObject(); result.put("permissionRequired", false); call.resolve(result);
                    } catch (Exception e) { call.reject("تعذر فتح شاشة التثبيت. أعد المحاولة."); }
                });
            } catch (Exception e) { call.reject("ملف التحديث غير جاهز. تحقّق من التحديث ونزّله من جديد."); }
        });
    }

    @Override
    protected void handleOnDestroy() {
        deadlines.shutdownNow();
        worker.shutdownNow();
        super.handleOnDestroy();
    }
}
