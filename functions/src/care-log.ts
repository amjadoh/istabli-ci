// إسطبلي (T-148، P-090): «سجل العلاج والزيارات» في بطاقة الخيل: مصروفاته لمرة واحدة بالتاريخ والوصف، بلا أي مبلغ ولا راتب.
import type { Row, State } from "./domain";
import { ownerPeriodsOf } from "./accounts";
import { businessDay } from "./dates";
import { ownerExpense } from "./estimates";
import { cashCategory } from "./finance";
import { ownerOnDate } from "./owner-transfer";

export type CareEntry = { id: string; date: string; name: string; by: "owner" | "direct" | "stable" };
/** وثيقة الخيل يقرؤها مالكه كاملة وحجمها محدود، فيُحفظ عليها آخر السجل فقط. */
export const CARE_LOG_LIMIT = 60;
type Source = Pick<State, "expenses" | "ownerPeriods">;
/** مصروف على هذا الخيل بعينه. مصروف قديم قد يكون بلا allocationScope ولا horseIds وله توزيع: يُقرأ التوزيع نفسه الذي يُبنى منه كشف المالك
 *  (accounts.ts)، فما يدفعه في كشفه لا يغيب عن سجله. */
const onHorse = (e: Row, id: string) =>
  e.allocationScope !== "all_active" && ((e.horseIds || []).includes(id) || Number(e.allocations?.[id] || 0) > 0);
/** ليس مصروف خيل: شراء مخزون، وراتب محمّل على الخيل (P-047) باسمه أو كما يصل الموظف (accountChargeOnly). */
const visit = (e: Row) => e.frequency === "once" && !e.accountChargeOnly && (e.expenseKind || "operating") === "operating" && !e.mealTypeId && cashCategory(e) !== "salary";
/** قبل أن يصير الخيل لمالكه الحالي: من فترات ملاكه، وإلا من يوم نقله (نقل بلا مبلغ لا يحفظ فترة). */
const beforeOwner = (s: Source, h: Row, day: string) => !!ownerOnDate(s, h, day) ||
  (!!h.ownerSince && day < String(h.ownerSince) && !ownerPeriodsOf(s, h).some((p) => day < String(p.from || "")));

/** `forOwner`: ما يراه مالك الخيل ووكيله: ما سُجّل عليه أو دفعه مباشرة، من يوم صار الخيل له. لا يُضاف هنا أي حقل مبلغ. */
export function careEntries(s: Source, horse: Row, forOwner: boolean): CareEntry[] {
  return ((s.expenses || []) as Row[])
    .filter((e) => onHorse(e, horse.id) && visit(e))
    .map((e): CareEntry => ({ id: String(e.id), date: businessDay(e.incurredAt || e.createdAt), name: String(e.name || ""),
      by: e.paidBy === "owner_direct" ? "direct" : ownerExpense(e) ? "owner" : "stable" }))
    .filter((x) => !forOwner || (x.by !== "stable" && !beforeOwner(s, horse, x.date)))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
    .slice(0, CARE_LOG_LIMIT);
}
/** يحدّث `careLog` على الخيول الممررة. يعيد true إن تغيّر شيء. القائمة الفارغة تُكتب [] فلا تُعاد قراءة المصروفات للخيل نفسه كل ساعة. */
export function refreshCareLogs(s: Source, horses: Row[], limit = Infinity) {
  let changed = 0;
  for (const horse of horses) {
    const log = careEntries(s, horse, true);
    if (Array.isArray(horse.careLog) && JSON.stringify(horse.careLog) === JSON.stringify(log)) continue;
    horse.careLog = log;
    if (++changed >= limit) break;
  }
  return changed > 0;
}
/** الخيول التي يمسها أمر: خيل المصروف الآن، وما كان المصروف في سجله قبل التعديل أو الحذف. */
export function careLogHorses(s: Pick<State, "horses" | "expenses">, action: string, id: string) {
  if (action === "horse.save") return s.horses.filter((h) => h.id === id);
  const now = new Set<string>(((s.expenses as Row[]).find((e) => e.id === id)?.horseIds || []) as string[]);
  return s.horses.filter((h) => now.has(h.id) || ((h.careLog || []) as CareEntry[]).some((x) => x.id === id));
}
