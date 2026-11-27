import { groupDues, type DatedDue } from "./upcoming-dues";
import type { State } from "./domain";
import { money, nextMonth } from "./domain";
import { accountingView, accountingStart } from "./accounting-boundary";
import { horseAccount } from "./accounts";
import { financialSummary } from "./finance";
import { inventoryNeeds } from "./inventory-needs";

/** Owner dues up to today, across every month of each statement (arrears included). */
export function ownerReceivablesToDate(input: State, today: string) {
  const s = accountingView(input);
  const monthStart = today.slice(0, 7) + "-01";
  let due = 0, collected = 0, priorArrears = 0;
  const future: DatedDue[] = [];
  for (const h of s.horses.filter((h) => h.status !== "private" && h.previousStatus !== "private")) {
    for (const item of horseAccount(s, h, today).items) {
      if (item.dueDate <= today) {
        due += item.amount;
        collected += item.paid;
        if (item.dueDate < monthStart) priorArrears += item.remaining;
      } else if (item.remaining > 0) future.push({ date: item.dueDate, amount: item.remaining });
    }
  }
  const outstanding = money(due - collected);
  return {
    due: money(due),
    collected: money(collected),
    outstanding,
    priorArrears: money(priorArrears),
    upcoming: money(future.reduce((total, due) => total + due.amount, 0)),
    upcomingDates: groupDues(future),
    rate: due > 0 ? Math.round((collected / due) * 1000) / 10 : null,
  };
}

/** Accrual income statement for an inclusive month range: owner revenue less every cost of those months. */
export function incomeStatement(input: State, from: string, to: string) {
  const s = accountingView(input);
  const valid = (m: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
  let [a, b] = [from, to];
  if (!valid(a) || !valid(b)) throw new Error("الفترة غير صحيحة");
  if (a > b) [a, b] = [b, a];
  const start = accountingStart(s).slice(0, 7);
  if (start && a < start) a = start;
  let revenue = 0, operating = 0, purchases = 0, months = 0;
  for (let m = a; m <= b && months < 240; m = nextMonth(m + "-01").slice(0, 7)) {
    const f = financialSummary(s, m);
    revenue += Number(f.revenue || 0);
    operating += Number(f.other || 0);
    purchases += Number(f.purchases || 0);
    months++;
  }
  const net = money(revenue - operating - purchases);
  return {
    from: a, to: b, months,
    revenue: money(revenue), operating: money(operating), purchases: money(purchases), net,
    margin: revenue > 0 ? Math.round((net / revenue) * 1000) / 10 : null,
  };
}

/** Each stocked item: what is available against a full inventory cycle's need. */
export function inventorySufficiency(s: State, today: string) {
  const needs = inventoryNeeds(s, today);
  const items = needs.items
    .map((x) => {
      const meal = s.mealTypes.find((m) => m.id === x.id);
      return {
        id: x.id,
        name: String(meal?.name || "صنف"),
        unit: x.unit,
        available: x.available,
        need: x.cycleQuantity,
        coverage: x.cycleQuantity > 0 ? Math.round((x.available / x.cycleQuantity) * 100) : null,
        archived: !!meal?.archived,
      };
    })
    .filter((x) => !x.archived && x.need > 0)
    .sort((a, b) => (a.coverage ?? 1e9) - (b.coverage ?? 1e9));
  return { cycle: { start: needs.start, end: needs.end }, items };
}
