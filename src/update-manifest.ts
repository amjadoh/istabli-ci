import { language } from "./i18n";
// تحديث تطبيق أندرويد من داخله: منطق خالص لفحص وصف آخر إصدار (latest.json) ومقارنة الإصدارات.
// لا يتصل بشيء ولا يقرأ الجهاز؛ تستخدمه src/updates.tsx وتغطيه tests/update-manifest.test.ts.
export const APP_PACKAGE_ID = "com.stablesplatform.app";
export const DEFAULT_UPDATE_MANIFEST_URL = "https://istabli.web.app/app/latest.json";
/** أكبر حجم مقبول لملف التطبيق (يطابق UpdatePolicy.MAX_APK_BYTES في الجهة الأصلية). */
export const MAX_APK_BYTES = 150 * 1024 * 1024;
const MIN_APK_BYTES = 100 * 1024;
const VERSION = /^\d+\.\d+\.\d+$/;

export type UpdateRelease = {
  packageId: string;
  versionName: string;
  versionCode: number;
  url: string;
  size: number;
  sha256: string;
  notes: string;
  /** إسطبلي (D-089، قرار أمجد ٢١ ديسمبر): أقل إصدار مسموح. نسخة مثبتة أقل منه ما تفتح لين تتحدّث. */
  minVersionCode?: number;
};
export type ManifestProblem =
  | "shape" | "package" | "version-name" | "version-code" | "min-version" | "not-newer" | "manifest-url" | "url" | "sha256" | "size";
export type ManifestCheck = { ok: true; release: UpdateRelease } | { ok: false; problem: ManifestProblem };

/** مقارنة رقمي إصدار بصيغة 1.2.3: موجب إن كان الأول أحدث، سالب إن كان أقدم، صفر إن تساويا. */
export function compareVersions(a: string, b: string): number {
  const parts = (value: string) => String(value).split(".").map((part) => (/^\d+$/.test(part) ? Number(part) : 0));
  const left = parts(a), right = parts(b);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const difference = (left[i] || 0) - (right[i] || 0);
    if (difference) return difference > 0 ? 1 : -1;
  }
  return 0;
}

function httpsUrl(value: unknown): URL | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.port ? url : null;
  } catch {
    return null;
  }
}

/**
 * يفحص وصف الإصدار المنشور قبل أي تنزيل. لا يُقبل إلا: حزمة تطبيقنا، رقم إصدار صحيح أكبر من المثبت،
 * ملف https على موقع الوصف نفسه، بصمة SHA-256 كاملة، وحجم معقول.
 */
export function checkUpdateManifest(
  value: unknown,
  installedVersionCode: number,
  manifestUrl: string = DEFAULT_UPDATE_MANIFEST_URL,
): ManifestCheck {
  const fail = (problem: ManifestProblem): ManifestCheck => ({ ok: false, problem });
  if (!value || typeof value !== "object" || Array.isArray(value)) return fail("shape");
  const m = value as Record<string, unknown>;
  if (m.packageId !== APP_PACKAGE_ID) return fail("package");
  if (typeof m.versionName !== "string" || !VERSION.test(m.versionName)) return fail("version-name");
  if (typeof m.versionCode !== "number" || !Number.isSafeInteger(m.versionCode) || m.versionCode < 1) return fail("version-code");
  // الحد الأدنى (اختياري): رقم صحيح لا يزيد على الإصدار المنشور نفسه، وإلا ما ينطلب تحديث لنسخة غير موجودة.
  if (m.minVersionCode !== undefined && (typeof m.minVersionCode !== "number" || !Number.isSafeInteger(m.minVersionCode) ||
    m.minVersionCode < 1 || m.minVersionCode > m.versionCode)) return fail("min-version");
  if (!Number.isSafeInteger(installedVersionCode) || m.versionCode <= installedVersionCode) return fail("not-newer");
  const source = httpsUrl(manifestUrl);
  if (!source) return fail("manifest-url");
  const url = httpsUrl(m.url);
  if (!url || url.origin !== source.origin || !url.pathname.endsWith(".apk")) return fail("url");
  if (typeof m.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(m.sha256)) return fail("sha256");
  if (typeof m.size !== "number" || !Number.isSafeInteger(m.size) || m.size < MIN_APK_BYTES || m.size > MAX_APK_BYTES) return fail("size");
  return {
    ok: true,
    release: {
      packageId: APP_PACKAGE_ID, versionName: m.versionName, versionCode: m.versionCode, url: url.href, size: m.size, sha256: m.sha256,
      notes: language==="en" && typeof m.notesEn==="string" ? m.notesEn.slice(0,2000) : typeof m.notes === "string" ? m.notes.slice(0, 2000) : "",
      ...(typeof m.minVersionCode === "number" ? { minVersionCode: m.minVersionCode } : {}),
    },
  };
}

/** إسطبلي (D-089): التحديث إجباري لما النسخة المثبتة أقل من الحد الأدنى في وصف الإصدار. */
export const updateRequired = (release: UpdateRelease | null, installedVersionCode: number | undefined) =>
  !!release && release.minVersionCode !== undefined && Number.isSafeInteger(installedVersionCode) && installedVersionCode! < release.minVersionCode;

/** نص وصف الإصدار كما نُزّل ← نتيجة الفحص (نص غير صالح = وصف غير صالح). */
export function checkUpdateManifestText(text: string, installedVersionCode: number, manifestUrl?: string): ManifestCheck {
  let value: unknown;
  try { value = JSON.parse(text); } catch { return { ok: false, problem: "shape" }; }
  return checkUpdateManifest(value, installedVersionCode, manifestUrl);
}
