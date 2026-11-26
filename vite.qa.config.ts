import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { webShims } from "./scripts/web-shims";
export default defineConfig({
  cacheDir: "node_modules/.vite-qa",
  optimizeDeps: { entries: ["tests/ui/*.html", "tests/auth-continuity.html"] },
  plugins: [
    {
      name: "local-fixture-only",
      enforce: "pre",
      resolveId(source, importer, options) {
        // لوحة البلاغات وحدها تقرأ بلاغات الفحص بدل قاعدة البيانات. أثناء فحص الاعتماديات المسبق يحفظ Vite
        // نتيجة الاستيراد لكل مجلد لا لكل ملف، فلا يُطبَّق البديل هناك وإلا وصل لملفات src/ الأخرى.
        if(source==='firebase/firestore' && !(options as { scan?: boolean } | undefined)?.scan && importer?.replace(/\\/g,'/').endsWith('/src/feedback.tsx'))
          return resolve('tests/ui/feedback-firestore.ts');
        // إسطبلي (المرحلة ٣): طبقات ما قبل الدخول تقرأ بيانات الفحص المحلية بدل الخادم.
        if (source === "./layer-service" && importer?.replace(/\\/g, "/").includes("/src/"))
          return resolve("tests/ui/layer-service.ts");
        if (
          source === "./service" &&
          importer?.replace(/\\/g, "/").includes("/src/")
        )
          return resolve("tests/ui/app-service.ts");
      },
    },
    react(),
  ],
  resolve: { alias: webShims },
  server: { host: "127.0.0.1", port: 5174, strictPort: true },
});
