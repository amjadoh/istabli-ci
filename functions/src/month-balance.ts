// «المتبقي حتى نهاية الشهر» على الخيل لمالك واحد (D-025، D-117، T-121، D-134): دالة واحدة للتقرير والبطاقة وقائمة الخيل وملف Excel والتوقع.
// رقم متراكم: من كل ما تاريخه حتى نهاية الشهر. شهر مقفل: من لقطته. وشهر مفتوح للتعديل يُحسب كاملًا، فما صُحّح في شهر قبله ينتقل إليه.
import { endOfMonth, horseAccount, incurredExpense, monthOwnership, type AccountItem } from "./accounts";
import { monthState } from "./month-state";
import { isPrivateHorse } from "./services";
import type { Row, State } from "./domain";

const cents = (n: number) => Math.round(n * 100);
const remaining = (list: AccountItem[]) => list.reduce((n, x) => n + cents(x.remaining), 0) / 100;
/** ما يدخله من بنود الكشف: ما موعده في الشهر أو قبله، ومصروف على المالك وقع حتى `day` (G-06). خدمات موعدها أول الشهر التالي خارجه.
 *  `day` الأقدم من اليوم ونهاية الشهر (الحكم 8). تستعملها البطاقة والكشف ورئيسية مالك الخيل والتقرير وتوقع النقد. */
export const dueInMonth = (x: AccountItem, end: string, day: string) => x.remaining > 0 && (x.dueDate <= end || incurredExpense(x, day));

/** الحالة التي يُحسب منها شهر مقفل أو مفتوح للتعديل، باسم صاحب الخيل في ذلك الشهر (D-129). */
export const monthView = (s: State, month: string) => monthOwnership(monthState(s, month), month);
/** `view` حالة الشهر (monthView)، و`today` اليوم، ولا يتجاوز القياس آخر الشهر. خيل سُجّل بعد إقفال الشهر ليس في لقطته، فلا متبقي له فيه، كصفّه الصفري في التقرير. */
export function monthBalance(view: State, h: Row, month: string, today: string, owner?: string) {
  const end = endOfMonth(month + "-01"), day = [today, end].sort()[0];
  const account = isPrivateHorse(h) || !view.horses.some((x) => x.id === h.id) ? undefined : horseAccount(view, h, day, end, owner, month), items = account?.items || [];
  const inside = items.filter((x) => dueInMonth(x, end, day)), after = items.filter((x) => x.remaining > 0 && !inside.includes(x));
  const of = (kind: AccountItem["kind"]) => remaining(inside.filter((x) => x.kind === kind));
  return { total: remaining(inside), late: remaining(inside.filter((x) => x.dueDate < day)), due: remaining(inside.filter((x) => x.dueDate >= day)),
    boarding: of("boarding"), services: of("service"), expenses: of("expense"), opening: of("opening"), credit: account?.credit || 0,
    overdueCycles: items.filter((x) => x.kind === "boarding" && x.remaining > 0 && x.dueDate < month + "-01").length,
    later: remaining(after), laterDate: after.map((x) => x.dueDate).sort()[0] || "" };
}
