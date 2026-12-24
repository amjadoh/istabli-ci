// إسطبلي (D-107، قرار أمجد ٢١ ديسمبر): خيل طلع وهو دافع رسوم شهر خروجه مقدّمًا: مالك الإسطبل يقرر كل مرة:
// «credit» الباقي يصير دفعة مقدّمة للمالك (الشهر ينحسب بأيام الإقامة)، أو «keep» ما يرجع شي والشهر انحسب كامل.
// مثال القرار: دفع إيواء ديسمبر 3,000 مقدّم، والخيل طلع 10 ديسمبر: الباقي تقريباً 2,000.
// دوال خالصة: الخادم (horse.checkout) ونموذج الإخراج.
import type { Row, State } from "./domain";
import { ALL_OWNERS, horseAccount, endOfMonth } from "./accounts";
import { boardingAmount, earliestExit, staysUntil } from "./boarding";

export type PrepaidExitChoice = "credit" | "keep";
export const PREPAID_EXIT_CHOICES: readonly PrepaidExitChoice[] = ["credit", "keep"];
export const PREPAID_EXIT_CHOOSE = "رسوم إيواء شهر الخروج مدفوعة؛ اختر: المتبقي دفعة مقدّمة للمالك، أو لا يُسترد شيء ويُحتسب الشهر كاملًا";
export const PREPAID_EXIT_ADMIN = "خروج خيل دافع رسوم شهر خروجه يقرره مالك الإسطبل أو نائبه";

/** الخيل بعد الإخراج بتاريخ `exit` (للحساب فقط). */
export function afterExit(h: Row, exit: string): Row {
  return { ...h, status: "archived", previousStatus: h.status, exitDate: exit, stayPeriods: staysUntil(h, exit) };
}

/**
 * بند إيواء شهر الخروج لو عليه دفعة، ومبلغه في الخيارين: `keep` كما كان قبل الإخراج، و`credit` بأيام الإقامة (يوم الخروج ما ينحسب).
 * null لو ما فيه شي يتقرر (البند غير مدفوع، أو المبلغين متساويين، أو ما له دورة محفوظة).
 */
export function prepaidExit(s: State, h: Row, exit: string, today: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(exit || "") || !h.accountVersion || exit < earliestExit(h)) return null;
  const month = exit.slice(0, 7);
  // إسطبلي (مراجعة المحاسب، 7): الشهر إيواء الخيل كله، والمدفوع من كشف المالك الحالي. كان الاثنان من كشفه وحده، فبعد نقل ملكية في الشهر نفسه
  // نقص إيواء الشهر (3,000 ← 2,000)، وأحيانًا لا يُسأل مالك الإسطبل.
  const of = (owner?: string) => horseAccount(s, h, today, endOfMonth(exit), owner).items.find((x) => x.kind === "boarding" && String(x.cycleKey || x.dueDate).slice(0, 7) === month);
  const item = of(), whole = of(ALL_OWNERS);
  const cycle = ((h.accountCycles || []) as Row[]).find((c) => String(c.dueDate).slice(0, 7) === month);
  if (!item || !whole || !cycle || !(item.paid > 0)) return null;
  const keep = whole.amount, before = keep - item.amount, credit = boardingAmount(afterExit(h, exit), month, Number(cycle.baseFee ?? item.baseFee ?? keep), "per_day");
  if (!(credit < keep)) return null;
  return { month, cycleKey: String(cycle.dueDate), paid: item.paid, keep, credit, back: Math.round((Math.min(item.paid, item.amount) - Math.min(item.paid, Math.max(0, credit - before))) * 100) / 100 };
}

/** يثبّت اختيار مالك الإسطبل على دورة شهر الخروج المحفوظة. */
export function applyPrepaidExit(h: Row, plan: NonNullable<ReturnType<typeof prepaidExit>>, choice: PrepaidExitChoice, by: string, now: string) {
  h.accountCycles = ((h.accountCycles || []) as Row[]).map((c) => String(c.dueDate) !== plan.cycleKey ? c
    : choice === "keep" ? { ...c, amount: plan.keep, billingPolicy: "full_month", prepaidExit: "keep" } : { ...c, billingPolicy: "per_day", prepaidExit: "credit" });
  h.prepaidExit = { month: plan.month, choice, keep: plan.keep, credit: plan.credit, by, at: now };
}
