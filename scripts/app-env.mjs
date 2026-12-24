// بيئات إسطبلي الحقيقية: الحي (istabli) والتجربة (istabli-qa). كل بيئة لها ملف إعداد محلي ‎.env.<الاسم> خارج المستودع،
// وتُختار بـ ISTABLI_ENV (الافتراضي live، فما يتغيّر شي على النشر والبناء الحالي).
// كل بيئة مربوطة بمشروعها بالاسم: إعداد live يشير لغير istabli، أو qa لغير istabli-qa = يتوقف قبل أي أمر.
export const APP_ENVS = {
  live: { project: "istabli", appId: "com.stablesplatform.app" },
  qa: { project: "istabli-qa", appId: "com.stablesplatform.app.qa" },
};

/** بصمة شهادة توقيع الإصدار (SHA-256، عامة: تُقرأ من أي APK منشور بـ apksigner verify --print-certs). المفتاح واحد للحي والتجربة
 *  (scripts/sign-github-apk.mjs). ANDROID_SHA256 في ملف الإعداد يحل محلها، ويقبل أكثر من بصمة بفاصلة (متجر Google يوقّع بمفتاحه). */
export const RELEASE_CERT_SHA256 = "F7:71:18:0E:AD:68:D5:3F:6E:1D:11:A2:BA:7E:A0:78:BF:C8:44:A0:A2:D5:FF:4B:8B:00:61:94:7C:6A:18:32";

/** محتوى ‎.well-known/assetlinks.json‎ لبيئة: يثبت لأندرويد أن روابط الموقع لهذا التطبيق (العطل 64). */
export function assetLinks(name, sha256 = "") {
  const prints = String(sha256 || RELEASE_CERT_SHA256).split(",").map((x) => x.trim().toUpperCase()).filter(Boolean);
  for (const print of prints) if (!/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(print)) throw new Error("ANDROID_SHA256: بصمة شهادة غير صحيحة");
  return [{
    relation: ["delegate_permission/common.handle_all_urls"],
    target: { namespace: "android_app", package_name: appEnv(name).appId, sha256_cert_fingerprints: prints },
  }];
}

/** البيئة المختارة (ISTABLI_ENV أو live). اسم غير معروف = خطأ. */
export function appEnv(name = process.env.ISTABLI_ENV || "live") {
  const env = APP_ENVS[name];
  if (!env) throw new Error(`بيئة غير معروفة: ${name} (المقبول live أو qa)`);
  return { name, ...env };
}

/** عنوان وصف التحديث داخل تطبيق أندرويد: لازم على موقع مشروع البيئة نفسه، فنسخة التجربة ما تكلم الحي أبداً. */
export function updateManifestUrl(name, value = "") {
  const { project } = appEnv(name);
  const url = value || `https://${project}.web.app/app/latest.json`;
  const host = new URL(url).host;
  if (host !== `${project}.web.app` && host !== `${project}.firebaseapp.com`)
    throw new Error(`عنوان التحديث (VITE_UPDATE_MANIFEST_URL) لازم على موقع ${project}`);
  return url;
}
