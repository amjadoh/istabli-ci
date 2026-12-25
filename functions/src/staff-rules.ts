// إسطبلي (D-128، قرارات أمجد ٢٢ ديسمبر ٢٠٢٦، docs/PERMISSIONS.md): حدود الموظف الجديدة في مكان واحد، يستعملها الخادم والواجهة معًا.
// - «اللي سجّله هو، في نفس اليوم بس» لثلاثة: إلغاء خدمة مسجّلة (P-025)، وفاتورة «على المالك» (P-044)، وتصحيح شراء المخزون (P-053).
// - بيانات الإسطبل (P-064) بقائمة حقول صريحة.
// - الخدمات والطلبات (P-017 وP-020 وP-021 وP-022) لا تغيّر مبلغًا حلّ موعده أو سُدّد منه شيء في كشف خيل.
import type { Actor, Row, State } from "./domain";
import { statementHorizon, expenseHasReceipt, ownerBilledExpense, EXPENSE_OWNER_BILLED_STAFF } from "./domain";
import { businessDay, purchasePeriod } from "./dates";
import { ALL_OWNERS, horseAccount, ownerPeriodsOf, ownerViews, wholeItemId } from "./accounts";
import { expenseHasTransferShare } from "./owner-transfer";
import { accountingStart } from "./accounting-boundary";
import { afterClosing, followingMonth, inClosedMonth } from "./periods";

export const STAFF_OWN_TODAY = "هذا الإجراء لمالك الإسطبل أو نائبه؛ ويستطيع الموظف إجراءه على ما سجّله بنفسه في يوم تسجيله فقط.";
export const STAFF_RECORD_ONLY = "يلغي الموظف الخدمة المسجّلة حسب عدد المرات فقط؛ إلغاء هذا البند لمالك الإسطبل أو نائبه.";
export const STAFF_ITEM_PAID = "على هذا البند دفعة مسجّلة؛ تعديله أو إلغاؤه لمالك الإسطبل أو نائبه.";
export const STAFF_ITEM_TRANSFERRED = "انتقلت ملكية الخيل بعد تسجيل هذا البند؛ تعديله أو إلغاؤه لمالك الإسطبل أو نائبه.";
export const STAFF_CORRECTED_BY_MANAGER = "عدّل مالك الإسطبل أو نائبه هذا السجل؛ أي تعديل بعده لهما.";
export const STAFF_MONTH_LOCKED = "هذا الشهر مقفل على الموظف؛ التصحيح فيه لمالك الإسطبل أو نائبه.";
export const SETTINGS_STAFF_FIELDS = "يعدّل الموظف اسم الإسطبل وموقعه وأرقام التواصل فقط؛ بقية الإعدادات لمالك الإسطبل أو نائبه.";

/** حقول «بيانات الإسطبل» (settings.save). ما عداها (المحاسبة، والتجهيز، والشروط، والصفحة العامة) له أمره ولا يمر من هنا. */
export const STABLE_DETAIL_FIELDS = ["stableName", "phone", "address", "city", "district", "whatsapp"] as const;

/** سجّله هذا العضو نفسه، في يوم اليوم نفسه بتوقيت الرياض. سجل بلا هوية أو بلا تاريخ (قديم) = لا. */
export function recordedByMeToday(a: Pick<Actor, "uid">, by: unknown, createdAt: unknown, now: string) {
  const day = businessDay(createdAt);
  return typeof by === "string" && !!by && by === a.uid && !!day && day === businessDay(now);
}
/** شهر لا يصحّح فيه الموظف: مقفل، أو فتحه مالك الإسطبل للتعديل، أو انقضى ويقفله الأمر التالي. الموظف يعرف معرّفات الأشهر وحدها. */
export function monthLockedForStaff(s: State, month: string, now: string) {
  const current = businessDay(now).slice(0, 7);
  return (s.financialPeriods || []).some((p) => p.id === month && (p.closed || p.reopened || month < current)) ||
    (s.closedMonths || []).includes(month) || (month < current && (s.openMonths || []).includes(month));
}
/** إسطبلي (T-109، D-112): شهر مقفل لا يُسجَّل فيه ما تاريخه `day`، فيُحتسب اليوم ومعه تاريخه الأصلي: شهره، وللخدمة أول شهر مقفل بعده كذلك (assertOpenFrom). شرط الخادم كما
 *  يراه من يسجّل، قبل الحفظ. "" = يُحتسب في تاريخه، أو يرفضه الخادم برسالته (قبل بداية الحسابات). */
export function lateEntryMonth(s: State, role: string | undefined, day: unknown, now: string, service = false) {
  const text = String(day || ""), today = businessDay(now), current = today.slice(0, 7), start = accountingStart(s);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || text.slice(0, 7) >= current || (start && text < start)) return "";
  const settled = role === "employee" ? s : afterClosing(s, today), closed = (m: string) => role === "employee" ? monthLockedForStaff(s, m, now) : inClosedMonth(settled, m);
  for (let m = text.slice(0, 7), n = 0; m < current && n < 1200; m = followingMonth(m), n++) {
    if (closed(m)) return m;
    if (!service) return "";
  }
  return "";
}
/** البنود التي سُدّد منها شيء، من كشف كل مالك وحده: مقدّمة المالك السابق لا تسدد بند الحالي (كشف `ALL_OWNERS` يجمع الدفعات فيخلطهما). */
export const paidItems = (s: State, h: Row, today: string) => new Set(ownerViews(s, h).flatMap((view) =>
  horseAccount(s, h, today, statementHorizon(s, h, today), view.key).items.filter((x) => x.paid > 0).flatMap((x) => [x.id, wholeItemId(x.id)])));
const paidOn = (s: State, h: Row, itemId: string, today: string) => paidItems(s, h, today).has(itemId);
/** نُقلت ملكية الخيل بعد تسجيل البند: صار على كشف مالك آخر أو قُسم بينهما، فلا يغيّره الموظف. */
const transferredSince = (s: State, h: Row, createdAt: unknown) => ownerPeriodsOf(s, h).some((p) => Date.parse(String(p.at)) >= Date.parse(String(createdAt)));

/** P-025: سبب منع الموظف من إلغاء خدمة مسجّلة، أو "". */
export function staffServiceCancelProblem(s: State, a: Pick<Actor, "uid">, h: Row, charge: Row, now: string) {
  if (charge.source !== "record") return STAFF_RECORD_ONLY;
  if (!recordedByMeToday(a, charge.createdBy, charge.createdAt, now)) return STAFF_OWN_TODAY;
  if (monthLockedForStaff(s, String(charge.date).slice(0, 7), now)) return STAFF_MONTH_LOCKED;
  if (transferredSince(s, h, charge.createdAt)) return STAFF_ITEM_TRANSFERRED;
  return paidOn(s, h, "service_charge_" + charge.id, businessDay(now)) ? STAFF_ITEM_PAID : "";
}
/** P-044: سبب منع الموظف من تعديل فاتورة «على المالك» مسجّلة، أو "". `s` فيها المصروف قبل التعديل. */
export function staffOwnerBilledProblem(s: State, a: Pick<Actor, "uid">, e: Row, now: string) {
  if (!ownerBilledExpense(e) || !recordedByMeToday(a, e.createdBy, e.createdAt, now)) return EXPENSE_OWNER_BILLED_STAFF;
  if (e.editedByOther) return STAFF_CORRECTED_BY_MANAGER;
  if (monthLockedForStaff(s, businessDay(e.incurredAt || e.createdAt).slice(0, 7), now)) return STAFF_MONTH_LOCKED;
  if (expenseHasTransferShare(s, e.id) || s.horses.some((h) => Number(e.allocations?.[h.id] || 0) > 0 && transferredSince(s, h, e.createdAt))) return STAFF_ITEM_TRANSFERRED;
  const today = businessDay(now);
  return expenseHasReceipt(e) || s.expensePayments.some((p) => p.expenseId === e.id) ||
    s.horses.some((h) => Number(e.allocations?.[h.id] || 0) > 0 && paidOn(s, h, "expense_" + e.id, today)) ? STAFF_ITEM_PAID : "";
}
/** P-053: سبب منع الموظف من تصحيح شراء، أو "". الهوية والتاريخ من عملية الشراء الأصلية، ولو صُحّحت بعدها. وشراء صحّحه مالك الإسطبل أو نائبه
 *  لا يصحّحه الموظف بعده (يكفي آخر تصحيح: بعد تصحيحهما لا يصل تصحيح من الموظف). */
export function staffPurchaseProblem(s: State, a: Pick<Actor, "uid">, original: Row, now: string) {
  if (original.movementKind !== "purchase" || !recordedByMeToday(a, original.performedBy, original.createdAt, now)) return STAFF_OWN_TODAY;
  if (original.latestCorrectionId && s.inventoryTransactions.find((x) => x.id === original.latestCorrectionId)?.performedBy !== a.uid) return STAFF_CORRECTED_BY_MANAGER;
  return monthLockedForStaff(s, purchasePeriod(original.paidAt), now) ? STAFF_MONTH_LOCKED : "";
}

/** أوامر صارت للموظف وتمس كشف خيل: لا تغيّر بندًا حلّ موعده أو سُدّد منه شيء (P-017 وP-020 وP-022). */
export const STAFF_STATEMENT_ACTIONS = new Set(["service.add.review", "timing.change.review", "horse.services.save", "horse.service.pause", "horse.service.resume"]);
export type DueItems = Map<string, { cents: number; due: boolean }>;
/** بنود الكشف التي حلّ موعدها أو سُدّد منها شيء. */
export function fixedItems(s: State, h: Row, today: string): DueItems {
  // لخيل انتقلت ملكيته قد يختلف رقم الجزء بين الكشفين، فالسداد يُقاس على البند كله.
  const paid = paidItems(s, h, today), whole = ownerPeriodsOf(s, h).length > 0;
  return new Map(horseAccount(s, h, today, statementHorizon(s, h, today), ALL_OWNERS).items
    .filter((x) => x.dueDate <= today || (whole ? paid.has(wholeItemId(x.id)) : x.paid > 0)).map((x) => [x.id, { cents: Math.round(x.amount * 100), due: x.dueDate <= today }]));
}
/** أكبر تغيير (ر.س) في بند ثابت بعد الأمر: تغيّر مبلغه، أو اختفى، أو رجع «لم يحل موعده». بند جديد (خدمة بدأت اليوم) ليس تغييرًا. */
export function fixedItemsChange(before: DueItems, s: State, h: Row, today: string) {
  const after = new Map(horseAccount(s, h, today, statementHorizon(s, h, today), ALL_OWNERS).items.map((x) => [x.id, x]));
  let most = 0;
  for (const [id, was] of before) {
    const x = after.get(id), cents = x ? Math.round(x.amount * 100) : 0;
    most = Math.max(most, Math.abs(cents - was.cents), was.due && x && x.dueDate > today ? was.cents : 0);
  }
  return most / 100;
}
