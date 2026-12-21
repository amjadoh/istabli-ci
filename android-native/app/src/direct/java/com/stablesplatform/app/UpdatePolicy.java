package com.stablesplatform.app;

/** قواعد ملف التحديث في الجهة الأصلية. الواجهة تفحص الوصف أولاً (src/update-manifest.ts) وهذه تعيد الفحص قبل أي تنزيل. */
final class UpdatePolicy {
    static final int METADATA_CONNECT_TIMEOUT_MS = 5000;
    static final int METADATA_READ_TIMEOUT_MS = 5000;
    static final int METADATA_TOTAL_TIMEOUT_MS = 12000;
    static final int METADATA_MAX_BYTES = 16384;
    static final long MAX_APK_BYTES = 150L * 1024 * 1024;

    /** عنوان https عادي بلا منفذ ولا بيانات دخول. */
    static boolean httpsUrl(String protocol, String host, int port, String userInfo) {
        return "https".equals(protocol) && host != null && !host.isEmpty() && port == -1 && userInfo == null;
    }
    static boolean valid(String host, String apkHost, int code, long installed, String version, String sha, long size) {
        return code > 0 && code > installed
            && version != null && version.matches("[0-9]+\\.[0-9]+\\.[0-9]+")
            && host != null && host.equals(apkHost)
            && sha != null && sha.matches("[a-f0-9]{64}")
            && size > 0 && size <= MAX_APK_BYTES;
    }
}
