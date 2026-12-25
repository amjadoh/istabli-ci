import type { State } from "./domain";
import { money } from "./domain";
import { accountingView } from "./accounting-boundary";
import { cashCategory, financialSummary } from "./finance";
import { isFeedPurchase, monthlyExpense } from "./estimates";
import { monthState } from "./month-state";

/** «الحركة المالية للشهر»: ملخص الشهر، ومعه رواتبه المخططة لتقرير قديم حُفظ بلا رواتب مفصولة. */
export function monthlyOverview(input: State, month: string) {
  const s = accountingView(input), basis = monthState(s, month);
  return { ...financialSummary(s, month), salaryPlan: money(basis.expenses.filter((e) => !isFeedPurchase(basis, e) && cashCategory(e) === "salary").reduce((n, e) => n + monthlyExpense(e, month), 0)) };
}
