// تطبيق أندرويد المستقل: التطبيق كله داخل الحزمة (‎.native/dist يبنيه scripts/android-native.mjs)، ومشروع أندرويد في android-native/.
// الغلاف الخفيف القديم في android/ لا علاقة له بهذا الملف.
import { existsSync } from "node:fs";
import type { CapacitorConfig } from "@capacitor/cli";
import brand from "./brand.json";
const config: CapacitorConfig = {
  appId: "com.stablesplatform.app",
  appName: brand.name,
  webDir: ".native/dist",
  includePlugins: [
    "@capacitor/app",
    "@capacitor/filesystem",
    "@capacitor/share",
    ...(existsSync("android-native/app/google-services.json") ? ["@capacitor/push-notifications"] : []),
    "@capacitor-firebase/authentication",
  ],
  plugins: {
    FirebaseAuthentication: { skipNativeAuth: true, providers: ["google.com"] },
  },
  // ISTABLI_WEBVIEW_DEBUG=1: نسخة اختبار فقط تسمح بفحص الواجهة من الحاسب عبر USB/ADB. لا تُستعمل للنسخة المنشورة.
  // نسخة التجربة (ISTABLI_ENV=qa) مفعّل فيها دايماً عشان أدوات الاختبار تتحكم فيها بالمحددات (Playwright عبر adb).
  // إسطبلي (الجولة ٢٨): لا backgroundColor هنا: خلفية WebView من app_background في MainActivity، فتتبع الوضع الليلي.
  android: { path: "android-native", minWebViewVersion: 108, webContentsDebuggingEnabled: process.env.ISTABLI_WEBVIEW_DEBUG === "1" || process.env.ISTABLI_ENV === "qa" },
};
export default config;
