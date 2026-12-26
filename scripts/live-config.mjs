// إعداد Firebase الذي يكتبه scripts/deploy-live.mjs للمشروع الحقيقي (firebase.live.json). مفصول هنا ليُفحص
// في الاختبارات دون تشغيل أي رفع: لا يقرأ ملفات ولا يتصل بشيء.

/** اسم وظيفة معاينة الرابط (functions/src/index.ts) ومساراها في الاستضافة. */
export const PREVIEW_FUNCTION = "stablePreview";
export const PREVIEW_SOURCES = ["/s/**", "/og/**"];

/** منطقة وظائف الخادم (FUNCTIONS_REGION) كما هي في إعداد الخادم functions/.env.<المشروع> أو إعداد الواجهة .env.live. */
export function functionsRegion(functionsEnv = {}, appEnv = {}) {
  const fromServer = String(functionsEnv.FUNCTIONS_REGION || "").trim(), fromApp = String(appEnv.VITE_FUNCTIONS_REGION || "").trim();
  if (!fromServer) throw new Error("المفتاح FUNCTIONS_REGION مفقود في إعداد الخادم");
  if (fromApp && fromServer !== fromApp)
    throw new Error("منطقة الوظائف مختلفة بين FUNCTIONS_REGION وVITE_FUNCTIONS_REGION");
  const region = fromServer;
  if (!/^[a-z]+-[a-z]+\d$/.test(region)) throw new Error("منطقة الوظائف غير صحيحة في FUNCTIONS_REGION");
  return region;
}

/** كل المسارات عدا المحجوزة لـFirebase (/__/…). تعبير RE2 بلا نظر للأمام. */
export const FRAME_PATHS = "^/$|^/(?:[^_]|_[^_]).*$";
export function liveConfig({ project, region, supportEmail = "", publicDir = ".live/dist" }) {
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project || "") || project.startsWith("demo-")) throw new Error("معرّف المشروع الحقيقي غير صحيح");
  return {
    functions: { source: "functions", predeploy: [] },
    firestore: { rules: "firestore.rules", indexes: "firestore.indexes.json" },
    hosting: {
      public: publicDir, ignore: ["firebase.json"],
      appAssociation: "NONE", // نقدّم ملف ربط تطبيق أندرويد (.well-known/assetlinks.json) بأنفسنا
      rewrites: [
        // معاينة رابط صفحة الإسطبل العامة وصورتها: وظيفة الخادم stablePreview في منطقتها (تعيد صفحة التطبيق نفسها
        // بوسوم الإسطبل المنشور، أو كما هي لغيره). يجب أن تسبق القاعدة العامة، وتُرفع الوظيفة قبل الاستضافة أو معها.
        ...PREVIEW_SOURCES.map((source) => ({ source, function: { functionId: PREVIEW_FUNCTION, region } })),
        { source: "**", destination: "/index.html" },
      ],
      headers: [
        // إسطبلي: صفحة التطبيق لا تُحفظ في المتصفح (كانت تُحفظ ساعة فيتأخر وصول كل تحديث)؛ يتحقق المتصفح منها كل مرة.
        // ملفات /assets/ بأسماء فريدة فتبقى محفوظة سنة (قاعدتها بعد هذه فتغلبها).
        { source: "**", headers: [{ key: "Cache-Control", value: "no-cache" }] },
        { source: "/assets/**", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
        { source: "**", headers: [{ key: "X-Content-Type-Options", value: "nosniff" }, { key: "Referrer-Policy", value: "no-referrer" }] },
        // إسطبلي: لا يُعرض التطبيق داخل إطار موقع آخر (خداع النقر). المسارات المحجوزة /__/ (إطار دخول Google) مستثناة.
        { regex: FRAME_PATHS, headers: [{ key: "X-Frame-Options", value: "DENY" }, { key: "Content-Security-Policy", value: "frame-ancestors 'none'" }] },
      ],
    },
    // إسطبلي: طريقتا الدخول المقبولتان في الخادم والقواعد: البريد وكلمة المرور (emailPassword)، وحساب Google.
    // لا تُفعَّل هنا أي طريقة أخرى (لا دخول مجهول): الخادم والقواعد يرفضانها أصلاً.
    ...(supportEmail ? { auth: { providers: { emailPassword: true, googleSignIn: {
      // إسطبلي (الجولة ٢٨): اسم التطبيق في نافذة موافقة Google بالاسم الإنجليزي المعتمد «Stably». يُرفع مع إعداد الدخول عند النشر.
      oAuthBrandDisplayName: "Stably", supportEmail,
      authorizedRedirectUris: [`https://${project}.firebaseapp.com/__/auth/handler`, `https://${project}.web.app/__/auth/handler`],
    } } } } : {}),
  };
}

/** أسطر KEY=VALUE من ملف إعداد (‎.env). */
export const parseEnv = (text) => Object.fromEntries(String(text || "").split("\n").filter((l) => /^[A-Z0-9_]+=/.test(l))
  .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]));
