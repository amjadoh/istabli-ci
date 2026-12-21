import { visitorRevenue } from "./receipt-cash";
import { groupDues, type DatedDue } from "./upcoming-dues";
import type { Row, State } from "./domain";
import { money, nextMonth } from "./domain";
import { accountingView, accountingStart } from "./accounting-boundary";
import { horseAccount, ownerPeriodsOf } from "./accounts";
import { financialSummary } from "./finance";
import { inventoryNeeds } from "./inventory-needs";
import { isPrivateHorse } from "./services";

/** Owner dues up to today, across every month of each statement (arrears included). */
export function ownerReceivablesToDate(input: State, today: string) {
  const s = accountingView(input);
  const monthStart = today.slice(0, 7) + "-01";
  let credit = 0, due = 0, collected = 0, priorArrears = 0;
  const future: DatedDue[] = [];
  const lateOwners = new Map<string,{name:string; amount:number}>();
  let dueToday = 0;
  // إسطبلي (D-021): خيل انتقلت ملكيته: كشف المالك الحالي وكشف كل مالك سابق بقي عليه شي، كلٌّ باسمه.
  const views = (h: Row) => [{ id: String(h.ownerId || ""), name: h.ownerName as string | undefined, key: undefined as string | undefined },
    ...[...new Map(ownerPeriodsOf(h).filter((p) => String(p.ownerId) !== String(h.ownerId)).map((p) => [String(p.ownerId), String(p.ownerName || "")])).entries()]
      .map(([id, name]) => ({ id, name, key: id }))];
  for (const h of s.horses.filter((h) => !isPrivateHorse(h))) for (const view of views(h)) {
    const account = horseAccount(s, h, today, undefined, view.key);
    credit = money(credit + account.credit);
    for (const item of account.items) {
      if (item.dueDate <= today) {
        due += item.amount;
        collected += item.paid;
        if (item.dueDate === today) dueToday += item.remaining;
        if (item.dueDate < today && item.remaining > 0) {
          const key = view.id || h.id;
          const row = lateOwners.get(key) || {name:view.name || s.owners.find(o=>o.id===key)?.displayName || "مالك",amount:0};
          row.amount = money(row.amount + item.remaining);
          lateOwners.set(key,row);
        }
        if (item.dueDate < monthStart) priorArrears += item.remaining;
      } else if (item.remaining > 0 && item.dueDate.slice(0,7) === today.slice(0,7)) future.push({ date: item.dueDate, amount: item.remaining });
    }
  }
  const outstanding = money(due - collected);
  return {
    credit, due: money(due),
    collected: money(collected),
    outstanding,
    priorArrears: money(priorArrears), dueToday: money(dueToday),
    lateOwners: [...lateOwners.values()].sort((a,b)=>b.amount-a.amount),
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
  let salary=0,salaryKnown=true,countDifference=0, revenue = 0, recoveries = 0, operating = 0, purchases = 0, feed = 0, manual = 0, incomplete = false, months = 0;
  for (let m = a; m <= b && months < 240; m = nextMonth(m + "-01").slice(0, 7)) {
    const f = financialSummary(s, m);
    // إسطبلي (D-110): إيراد الزوار بشهر الموعد.
    revenue += Number(f.revenue || 0) + (f.visitors ?? visitorRevenue(s,m));
    // إسطبلي (D-017، قرار أمجد ٢١ ديسمبر): «مصروفات على المالك» مثل التقرير (monthMovement): إيراد (استرداد) وتكلفة بنفس المبلغ،
    // فرقم الإيراد يطابق التقرير والصافي ما يتغير. كانت قائمة الدخل تسقطها من الاثنين.
    recoveries += Number(f.recoveries || 0);
    operating += Number(f.other || 0);
    if(f.salary==null) salaryKnown=false; else salary+=f.salary;
    purchases += Number(f.invoicePurchases ?? f.purchases ?? 0);
    countDifference += f.consumption?.countDifference ?? 0;
    feed += f.consumption?.feed ?? 0;
    manual += f.consumption?.manual ?? 0;
    incomplete ||= !f.consumption || f.consumption.incomplete;
    months++;
  }
  revenue += recoveries;
  const net = money(revenue - operating - recoveries - feed - manual - countDifference);
  return {
    from: a, to: b, months, salary:salaryKnown ? money(salary) : null, countDifference:money(countDifference), feed: money(feed), manual: money(manual), incomplete,
    revenue: money(revenue), recoveries: money(recoveries), operating: money(operating), purchases: money(purchases), net,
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
