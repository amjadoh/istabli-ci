// إسطبلي (الجولة ٢٧): اسم بند «رصيد سابق» في كشف الحساب والتصدير بلغة الواجهة («رصيد سابق حتى 31 أكتوبر 2026»).
// الخادم يحفظ الاسم بالعربية؛ الواجهة تعرضه من التاريخ نفسه فلا يظهر نص عربي في الواجهة الإنجليزية.
import type { Row } from "../functions/src/domain";
import { language, t } from "./i18n";
import { countPhrase, displayDate, formatMonthName } from "./format";
import { dayText } from "../functions/src/dates";
import { chargeName } from "../functions/src/accounts";
import { EXPENSE_BEFORE_TRANSFER } from "../functions/src/owner-transfer";
import { COUNT_NOUNS, type CountNoun } from "../functions/src/arabic-count";

export const dayMonthName = (day: string) => `${Number(day.slice(8, 10))} ${formatMonthName(day.slice(0, 7))}`;
export const openingItemName = (item: { dueDate: string }) => t("openingBalanceItem", { date: dayMonthName(item.dueDate) });

/** إسطبلي (T-109، D-112): «تاريخه الأصلي 10/11/2026» لبند نُسي واحتُسب في شهر بعده، أو "". */
export const originalDateText = (row?: Record<string, any> | null) => row?.originalDate ? t("originalDateLine", { date: displayDate(String(row.originalDate)) }) : "";
/** الاسم ومعه تاريخه الأصلي بين قوسين، للملفات (بلا علامات الاتجاه التي تُعرض بها التواريخ في الشاشة). */
export const datedName = (name: string, row?: Record<string, any> | null) => row?.originalDate ? `${name} (${t("originalDateLine", { date: dayText(row.originalDate) })})` : name;
/** إسطبلي (T-153): اسم بند السند للإدارة: مصروف حُفظ باسم محايد لأن الدافع لم يكن مالك الخيل وقت تسجيله، باسمه من وثيقته. مالك الخيل لا تصله الوثيقة، فيبقى له المحايد. */
export const receiptItem = <T extends Record<string, any>>(x: T, expenses?: Row[]): T => {
  const expense = x.name === EXPENSE_BEFORE_TRANSFER ? expenses?.find((e) => e.id === x.expenseId) : undefined;
  return expense ? { ...x, name: chargeName(expense) } : x;
};
/** عدد محفوظ آخر الاسم: «(3 جلسات)»، «(مرتان)»، «(11 يومًا)». */
const SAVED_COUNTS = (["session", "time", "day"] as const).map((noun: CountNoun) => {
  const [one, two, , ...many] = COUNT_NOUNS[noun];
  return { noun, pattern: new RegExp(`\\((?:(${one})|(${two})|(\\d+) (?:${[...many, one.split(" ")[0]].join("|")}))\\)$`) };
});
/** إسطبلي (الجولة الخامسة، البند 19): أسماء يركّبها الخادم ويحفظها بالعربية (رسوم الحجز، والعدد، والإيواء، وشراء المخزون) تُترجم عند العرض في
 *  الواجهة الإنجليزية. الاسم الذي كتبه المستخدم يبقى كما هو، ولا تتغير بيانات محفوظة. `row`: صاحب الاسم، ليُعرف شراء المخزون من مصروف سمّاه المستخدم. */
export function savedName(value: unknown, row?: Row): string {
  const text = String(value ?? "");
  if (language !== "en") return text;
  if (text === "مبلغ محمّل على حساب الخيل") return t("chargeBilledToHorse");
  if (text === EXPENSE_BEFORE_TRANSFER) return t("expenseBeforeTransfer");
  let name = text.replace(/^رسوم عدم حضور: /, () => t("noShowFee") + ": ").replace(/^رسوم إلغاء متأخر: /, () => t("lateCancellationFee") + ": ")
    .replace(/^إيواء (?=\d{4}-\d{2}$)/, () => t("boarding2") + " ");
  if (row?.stockTransactionId) name = name.replace(/^تسوية شراء (.*)$/, (_, item: string) => t("savedPurchaseAdjustment", { item })).replace(/^شراء (.*)$/, (_, item: string) => t("savedPurchaseOf", { item }));
  for (const { noun, pattern } of SAVED_COUNTS) name = name.replace(pattern, (_, one, two, n) => `(${countPhrase(one ? 1 : two ? 2 : Number(n), noun)})`);
  return name;
}
