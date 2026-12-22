// بيئات إسطبلي الحقيقية: الحي (istabli) والتجربة (istabli-qa). كل بيئة لها ملف إعداد محلي ‎.env.<الاسم> خارج المستودع،
// وتُختار بـ ISTABLI_ENV (الافتراضي live، فما يتغيّر شي على النشر والبناء الحالي).
// كل بيئة مربوطة بمشروعها بالاسم: إعداد live يشير لغير istabli، أو qa لغير istabli-qa = يتوقف قبل أي أمر.
export const APP_ENVS = {
  live: { project: "istabli", appId: "com.stablesplatform.app" },
  qa: { project: "istabli-qa", appId: "com.stablesplatform.app.qa" },
};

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
