import { en } from "./src/i18n/en";
import { existsSync } from "node:fs";
import { defineConfig, loadEnv } from "vite";
import brand from "./brand.json";
import react from "@vitejs/plugin-react";
import { webShims } from "./scripts/web-shims";
// الوضع native: حزمة الويب داخل تطبيق أندرويد المستقل (‎.native/dist). فيه مكتبات Capacitor الحقيقية بلا بدائل الويب،
// وإعداد Firebase نفسه الذي يستخدمه الموقع الحقيقي (‎.env.live المحلي خارج المستودع). باقي الأوضاع كما هي ببدائل الويب.
export default defineConfig(({ mode }) => {
  const native = mode === "native";
  const live = native ? loadEnv("live", process.cwd(), "VITE_") : {};
  if (native && (!live.VITE_PROJECT_ID || !live.VITE_FIREBASE_API_KEY)) throw new Error("لا يوجد .env.live (إعداد المشروع الحقيقي) لبناء تطبيق أندرويد");
  // الروابط التي يشاركها التطبيق (الدعوة والصفحة العامة) تشير إلى الموقع لا إلى عنوان التطبيق الداخلي.
  if (native && !live.VITE_SHARE_ORIGIN) live.VITE_SHARE_ORIGIN = `https://${live.VITE_PROJECT_ID}.web.app`;
  // بريد المؤسس القديم في الملف المحلي لا يدخل حزمة التطبيق.
  delete live.VITE_FOUNDER_EMAIL;
  live.VITE_HAS_FCM = native && existsSync("android-native/app/google-services.json") ? "1" : "0";
  return {
    plugins: [react(), {
      name: "opening-brand-colors",
      transformIndexHtml(html) {
        const opening = (value:string) => value.replace("{brand}",brand.latinName);
        return html.replace("__ENGLISH_OPENING__", JSON.stringify({title:opening(en.appTitle),brand:brand.latinName,opening:opening(en.opening),seal:opening(en.seal),progress:opening(en.openingProgress),caption:opening(en.openingNow)})).replace(/__BRAND_LATIN__/g, brand.latinName).replace(/__OPENING_(dark|light)_(ink|paper|line)__/g, (_, theme: "dark" | "light", token: "ink" | "paper" | "line") => brand.colors[theme][token]);
      },
    }],
    resolve: { alias: native ? {} : webShims },
    envPrefix: "VITE_",
    define: Object.fromEntries(Object.entries(live).map(([key, value]) => [`import.meta.env.${key}`, JSON.stringify(value)])),
    optimizeDeps: { entries: ["index.html"] },
    build: { target: "chrome108", chunkSizeWarningLimit: 1000, ...(native ? { outDir: ".native/dist", emptyOutDir: true } : {}) },
  };
});
