// غير المسدد من مصروفات الإسطبل، دالة واحدة لتوقع النقد وسطر الرئيسية وصفحته وحذف الحساب (T-132 ب، D-134 الحكم 6، D-139): كل شهر من أول شهر للمصروف (أو بداية
// الحسابات) إلى `through`، بتعريفه في ذلك الشهر إن حُفظ وإلا التعريف الحالي، وهو ما يقبل الخادم سداده (expense.pay). ومصروف متكرر حُذف أو تأخرت بدايته يبقى ما لم يُسدد
// من أشهره المحفوظة. وشراء آجل فاتورة واحدة بإجماليها الصحيح في شهرها. وخطة شراء علف متكررة ليست فاتورة، فلا تُعد.
import { money, type Row, type State } from "./domain";
import { accountingStart, accountingView } from "./accounting-boundary";
import { businessDay } from "./dates";
import { isFeedPurchase, monthlyExpense } from "./estimates";
import { addMonths } from "./fee-change";
import { cashCategory, expensePaid, isSupplierBill, supplierBill } from "./finance";
import { monthState, savedMonth, withStaffMonths } from "./month-state";

export type UnpaidExpense = { expenseId: string; name: string; period: string; planned: number; paid: number; remaining: number; historical: boolean };
type Invalid = (e: Row, month: string) => boolean;

/** أشهر محفوظة يعرف الموظف معرّفاتها ولم تصله لقطتها بعد (employeeMonth). */
const unseenMonths = (s: State, through: string) => new Set([...(s.closedMonths || []), ...(s.openMonths || [])]
  .filter((m) => m < through && ![...s.financialPeriods, ...(s.staffMonths || [])].some((p) => p.id === m)));

function unpaidRows(input: State, through: string, invalid: Invalid, unseen: Set<string>) {
  const s = accountingView(withStaffMonths(input)), books = accountingStart(s).slice(0, 7), rows: UnpaidExpense[] = [];
  // متكرر بلا بداية يُحتسب من بداية الحسابات، كما يقبل الخادم سداده.
  const first = (e: Row) => {
    const own = e.frequency === "once" ? businessDay(e.incurredAt || e.createdAt) : String(e.startMonth || books || businessDay(e.createdAt));
    return own && [own.slice(0, 7), books].sort()[1];
  };
  const add = (e: Row, period: string, planned: number, paid: number) => {
    const remaining = money(Math.max(0, planned - paid));
    if (remaining > 0) rows.push({ expenseId: e.id, name: e.name || "مصروف", period, planned, paid, remaining, historical: period < through });
  };
  const known = [...s.expenses, ...s.financialPeriods.flatMap((p) => (p.basis?.expenses || []) as Row[])].filter((e) => !e.payLater).map(first).filter(Boolean);
  // بلا حد لعدد الأشهر: فاتورة بتاريخ 2016 داخل الحسابات دين قائم، ويمنع حذف الحساب.
  const from = [...known, through].sort()[0], months: string[] = [];
  for (let m = through; m >= from; m = addMonths(m, -1)) months.unshift(m);
  for (const month of months) {
    const view = monthState(s, month);
    for (const e of view.expenses) {
      if (e.payLater || e.frequency !== "once" && (unseen.has(month) || isFeedPurchase(view, e))) continue;
      const begins = first(e);
      // مصروف لمرة واحدة في شهره وحده، وما لا تاريخ له يُسجَّل ناقصًا مرة واحدة في آخر شهر.
      if (begins ? begins > month || e.frequency === "once" && begins !== month : month !== through) continue;
      if (!invalid(e, month)) add(e, month, monthlyExpense(e, month), expensePaid(s, e.id, month));
    }
  }
  for (const e of s.expenses.filter(isSupplierBill)) {
    const bill = supplierBill(s, e);
    if (bill.period <= through && (!books || bill.period >= books) && !invalid(e, bill.period)) add(e, bill.period, bill.total, bill.paid);
  }
  return rows.sort((a, b) => a.period.localeCompare(b.period));
}
/** بنود «رواتب ومصروفات لم تُسدَّد» الأقدم أولًا. `invalid`: مصروف مبلغه أو تاريخه غير مكتمل، فلا يُحسب (يسجّله صاحب الاستدعاء).
 *  الموظف: المتكرر في شهر محفوظ لم تصله لقطته لا يُعد بمبلغ اليوم (كهرباء نوفمبر 800 لا 1,000، والخادم يرفض الزيادة)؛ يظهر بمبلغه حين تصل. */
export const unpaidExpenses = (input: State, through: string, invalid: Invalid = () => false) => unpaidRows(input, through, invalid, unseenMonths(input, through));
/** في الخادم، لكل موظف: الأشهر المحفوظة التي عليها مصروف متكرر غير مسدد يراه (بلا رواتب)، بتعريف كل شهر لا بتعريف اليوم. معرّفات وحدها، بلا أسماء ولا مبالغ. */
export function unpaidSavedMonths(input: State, through: string) {
  const saved = new Set(input.financialPeriods.filter((p) => savedMonth(p) && p.basis).map((p) => String(p.id)));
  return [...new Set(unpaidExpenses(input, through, (e) => e.frequency === "once" || !!e.payLater || cashCategory(e) === "salary").map((x) => x.period))].filter((m) => saved.has(m));
}
/** في التطبيق: ما لم تصل لقطته بعد من تلك الأشهر. */
export function staffMonthsToLoad(input: State, through: string) {
  const unseen = unseenMonths(input, through);
  return (input.unpaidMonths || []).filter((m) => unseen.has(m));
}
