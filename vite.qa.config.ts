import { defineConfig, searchForWorkspaceRoot } from "vite";
import react from "@vitejs/plugin-react";
import { dirname, resolve } from "node:path";
import { realpathSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
import { webShims } from "./scripts/web-shims";
export default defineConfig({
  cacheDir: ".qa-results/vite-cache",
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
  server: {
    host: "127.0.0.1", port: 5174, strictPort: true,
    // إسطبلي: خط الواجهة يُخدَم من مكانه الحقيقي. في شجرة عمل مجلد node_modules فيها وصلة إلى مستودع آخر يحوّل Vite
    // الاستيراد إلى المسار الحقيقي (‎/@fs/…/repo/node_modules/@fontsource/…‎)، وهو خارج قائمة الخدمة الافتراضية فيرد 403
    // على ملفات woff، فتقيس الفحوص بخط بديل. نسمح بمجلد الخط وحده (بمساره الحقيقي) فوق الجذر الافتراضي.
    fs: { allow: [searchForWorkspaceRoot(process.cwd()), ...["noto-sans-arabic", "readex-pro", "markazi-text"].map((font) => dirname(realpathSync(require.resolve(`@fontsource/${font}/package.json`))))] },
  },
});
