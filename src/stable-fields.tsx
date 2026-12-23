// إسطبلي (الجولة ٣٢): قطع مشتركة بين بوابة الإسطبل («اختر الإسطبل» و«أنشئ إسطبلك») و«الصفحة العامة» في إدارة الإسطبل.
// وفي الجولة ٣٣: قواعد خالصة صغيرة تستعملها App.tsx وإدارة الإسطبل (ربط سجل المالك، قائمة الخيل الفارغة، «يحتاج شراء»، العودة بعد تغيير اللغة)، فتُختبر مباشرة.
import { MAX_STABLES_PER_ACCOUNT } from "../functions/src/layer-text";
import { languageKey, t } from "./i18n";

/** D-06 (الصف 50: «مالك الإسطبل» و«نائب مالك الإسطبل»): صفة العضو في «اختر الإسطبل».
 * إسطبلي (الجولة ٣٣، ج-01): primary في فهرس العضوية true = المنشئ «مالك الإسطبل»، وfalse = «نائب مالك الإسطبل»، وبلا قيمة (فهرس قديم
 * لم يُصلحه ensureProfile بعد) لا تسمية: لا يُستنتج «نائب» (كان «إسطبل الجزيرة» يظهر «نائب مالك الإسطبل» لمالكه في أول عرض). */
export function membershipRoleLabel(m: { role: string; primary?: boolean }) {
  if (m.role === "admin") return m.primary === true ? t("stableOwner") : m.primary === false ? t("deputyStableOwner") : "";
  const labels: Record<string, string> = { employee: t("staffMember"), owner: t("horseOwner2"), viewer: t("ownerSAgent"), visitor: t("visitor2") };
  return labels[m.role] || "";
}

/** B-18 (الصف 159: «التعريف (300 حرف)»): حد التعريف بالإسطبل، كالخادم (functions/src/layer-text.ts descriptionMax). */
export const DESCRIPTION_MAX = 300;

/** حقل التعريف: إلزامي بعلامة «*» بجانب اسمه، وعدّاد «{n}/300». */
export function DescriptionField({ label, value, placeholder, onChange }: { label: string; value: string; placeholder?: string; onChange: (value: string) => void }) {
  return (
    <label className="field">
      <span>{label} <b aria-hidden="true">*</b></span>
      <textarea value={value} required maxLength={DESCRIPTION_MAX} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />
      <small className="muted field-counter" aria-live="polite">{t("descriptionCounter", { n: value.length })}</small>
    </label>
  );
}

type OwnerRecord = { id: string; displayName?: string; linkedUserId?: string; deleted?: boolean; disabled?: boolean };
/**
 * إسطبلي (الجولة ٣٣، ربط الوكيل): «ربط بسجل مالك (اختياري)» في نموذج العضوية. «وكيل المالك» يُربط بسجل مالك له حساب
 * (الخادم يقبل الوكيل على سجل مربوط: functions/src/layers.ts وmanageMember)، فتظهر له كل السجلات؛ وبقية الأنواع بالسجلات غير
 * المربوطة أو المربوطة بهذا العضو نفسه (الخادم يرفض «مالك خيل» على سجل مربوط بحساب آخر).
 */
export function ownerLinkOptions(owners: OwnerRecord[], role: string | undefined, memberId?: string): [string, string][] {
  return [["", t("noLink")], ...owners
    .filter((x) => role === "viewer" || !x.linkedUserId || x.linkedUserId === memberId)
    .map((x) => [x.id, x.displayName || ""] as [string, string])];
}
/**
 * إسطبلي (الجولة ٣٣ الإصلاح، المراجع ٦ وCodex ٦): حقل خياراته تتبع القيم (optionsFor) تُمسح قيمته إلى "" (بلا ربط) حين تخرج من خياراته
 * الجديدة؛ مثل تغيير «وكيل المالك» المربوط بسجل له حساب إلى «مالك خيل»: لا يُرسل سجل لا تعرضه القائمة.
 */
export function dropStaleOptions<V extends Record<string, unknown>>(values: V, fields: { name: string; optionsFor?: (v: Record<string, any>) => [string, string][] }[]): V {
  let next = values;
  for (const f of fields) {
    const value = next[f.name];
    if (!f.optionsFor || value == null || value === "") continue;
    if (!f.optionsFor(next).some(([id]) => id === String(value))) next = { ...next, [f.name]: "" };
  }
  return next;
}
/** سجلات الملاك في دعوة «مالك خيل» أو «وكيل المالك» (InvitesPanel): الوكيل يرى المربوط أيضًا، والمحذوف والمعطّل لا يظهران. */
export const inviteOwnerChoices = <T extends OwnerRecord>(owners: T[], role: string) =>
  owners.filter((owner) => (role === "viewer" || !owner.linkedUserId) && !owner.deleted && !owner.disabled);
/** إسطبلي (M3، أمر ٥ ديسمبر): دعوة النائب لا تُنشأ بلا بريد صحيح (الخادم يرفضها أيضًا). يعيد سبب تعطيل «إنشاء رابط الدعوة» أو "". */
export const inviteEmailProblem = (role: string, email: string) =>
  role === "admin" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? t("deputyInviteNeedsEmail") : "";
/** إسطبلي (الجولة ٣٣، B-07): حالة الصنف «يحتاج شراء» في نافذته (الكمية موجبة والنقص المتوقع حتى آخر الشهر أكبر من صفر). */
export const stockItemNeedsPurchase = (currentStock: unknown, need?: { shortage: number }) =>
  Number(currentStock) > 0 && (need?.shortage || 0) > 0;
/**
 * إسطبلي (الجولة ٣٣ الإصلاح، B-07، المراجع ٧): الصنف «للشراء»: نفد أو بنقص للتحقق أو بلغ حد التنبيه أو ينقص حتى آخر الشهر. الشرط نفسه
 * يعدّ «للشراء» في نظرة المخزون (StockOverview) ويلوّن حالة الصنف بالأحمر، ويُظهر زر «شراء» في نافذة الصنف (كان للكمية الموجبة وحدها).
 */
export const stockItemToBuy = (item: Record<string, any>, need?: { shortage: number }) =>
  Number(item.currentStock) <= Number(item.minThreshold || 0) || (need?.shortage || 0) > 0;
/**
 * إسطبلي (الجولة ٣٣، A-23): قائمة الخيل الفارغة: "none" = لا خيل في الإسطبل (بلا بحث ولا تصفية، في «النشطة») فتُعرض «لا خيل بعد»
 * مع زر الإضافة أو «طلب إيواء»؛ و"filtered" = البحث أو التصفية أو الأرشيف أفرغها؛ و"" = في القائمة خيل.
 */
export function horseListEmpty(v: { rows: number; search: string; archived: boolean; horseFilter: string; horseOwner: string }): "" | "none" | "filtered" {
  if (v.rows > 0) return "";
  return !v.search && !v.archived && v.horseFilter === "all" && v.horseOwner === "all" ? "none" : "filtered";
}

/**
 * إسطبلي (الجولة ٣٣، ج-03، جوال حقيقي): تغيير اللغة يعيد تحميل التطبيق (LanguageChoice: location.reload)، فكانت الصفحة تعود للبداية،
 * وصاحب الحساب الذي هو مالك إسطبل ومشرف منصة معًا يُنقل إلى «إدارة المنصة» بدل البقاء في «حسابي». قبل إعادة التحميل بسبب اللغة
 * وحدها تُحفظ الصفحة المفتوحة في جلسة المتصفح (sessionStorage، تُقرأ مرة واحدة وتُمحى)، ثم يعود إليها التطبيق.
 */
export const LANGUAGE_RESUME_KEY = "stables.languageResume";
export type LanguageResume = { who: string; tab: string; stableViewUid: string; href: string };
type SessionStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const session = (): SessionStore | null => { try { return typeof sessionStorage === "undefined" ? null : sessionStorage; } catch { return null; } };
/** هل الصفحة تُغادَر لأن اللغة المحفوظة صارت غير لغة الواجهة الحالية؟ */
export function languageSwitching(current: string, storage: Pick<Storage, "getItem"> | null = (() => { try { return localStorage; } catch { return null; } })()) {
  try { const saved = storage?.getItem(languageKey); return !!saved && saved !== current; } catch { return false; }
}
export function saveLanguageResume(value: LanguageResume, storage: SessionStore | null = session()) {
  try { storage?.setItem(LANGUAGE_RESUME_KEY, JSON.stringify(value)); } catch { /* التخزين غير متاح. */ }
}
/** يُقرأ مرة ويُمحى، ولا يُستعمل إلا لإعادة تحميل العنوان نفسه (لا لفتح رابط آخر بعد تغيير اللغة). */
export function takeLanguageResume(storage: SessionStore | null = session(), href = typeof location === "undefined" ? "" : location.href): LanguageResume | null {
  try {
    const raw = storage?.getItem(LANGUAGE_RESUME_KEY);
    storage?.removeItem(LANGUAGE_RESUME_KEY);
    const v = raw ? JSON.parse(raw) : null;
    return v && typeof v.who === "string" && typeof v.tab === "string" && v.href === href
      ? { who: v.who, tab: v.tab, stableViewUid: typeof v.stableViewUid === "string" ? v.stableViewUid : "", href } : null;
  } catch { return null; }
}
/** إسطبلي (العطل 49): الحد يظهر قبل النموذج: كان يظهر بعد تعبئته كله. من فهرس العضويات (primary = منشئ الإسطبل)، والخادم يفحصه عند الإنشاء. */
export const atStableLimit = (list: { primary?: boolean }[]) => list.filter((x) => x.primary === true).length >= MAX_STABLES_PER_ACCOUNT;
