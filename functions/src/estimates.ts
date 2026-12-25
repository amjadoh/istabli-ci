import { accountingView, boundedExpense } from './accounting-boundary';
import { money, shares } from "./domain";
import type { State, Row } from "./domain";
import { previousFeedingDay, feedingMeasure, feedingUnitPrice, expenseFeedMeal, feedingAtDate, feedingOnDate, feedingSkipped, horsePresentOn } from "./feeding";
import { businessDay, daysIn, purchasePeriod } from "./dates";
import { presentDays, privateInMonth } from "./month-state";
import { ownerReceipts, receiptsTotal } from "./receipt-cash";
import { costEntries } from "./recorded-consumption";

export function isFeedPurchase(s: State, e: Row) {
  return e.expenseKind === "feed_purchase" || !!expenseFeedMeal(e, s.mealTypes);
}
/** بند «مصروفات على المالك» (والسند القديم بلا chargedTo وله توزيع على خيل). تعريف واحد للحساب والنموذج والخادم (T-132 ب). */
export const ownerExpense = (e: Row) => e.chargedTo === "owner" || (!e.chargedTo && Object.keys(e.allocations || {}).length > 0);
export function coveredFeedPlan(s: State, e: Row, month: string) {
  const meal = expenseFeedMeal(e, s.mealTypes);
  return (
    !!meal &&
    e.frequency !== "once" &&
    s.expenses.some(
      (x) =>
        x.stockTransactionId &&
        x.mealTypeId === meal.id &&
        purchasePeriod(x.incurredAt) === month,
    )
  );
}

export function monthDays(month: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error("الشهر غير صحيح");
  return daysIn(month);
}

export function monthlyExpense(e: Row, month: string) {
  const days = monthDays(month),
    cost = Number(e.cost || 0);
  // إسطبلي (D-141): مصروف لمرة واحدة بتاريخ وقوعه وحده، ولو حُفظ معه شهر بداية.
  if (e.frequency === "once")
    return businessDay(e.incurredAt || e.createdAt).slice(0, 7) === month && (!e.accountingStartDate || businessDay(e.incurredAt || e.createdAt)>=e.accountingStartDate)
      ? money(cost)
      : 0;
  const bound=boundedExpense(e,month,days);
  if(bound.blocked) return 0;
  if (e.startMonth && e.startMonth > month) return 0;
  return money(
    cost *
      (e.frequency === "daily"
        ? bound.days
        : e.frequency === "weekly"
          ? bound.days / 7
          : bound.days / days),
  );
}

export const expenseIsShared = (e: Row) =>
  e.allocationScope === "all_active" || !e.horseIds?.length;

export function expenseShares(s: State, e: Row, month: string) {
  s=accountingView(s);
  if (
    !expenseIsShared(e) &&
    e.frequency === "once" &&
    Object.keys(e.allocations || {}).length
  )
    return monthlyExpense(e, month)
      ? (e.allocations as Record<string, number>)
      : {};
  const targets = expenseIsShared(e)
    ? s.horses
        .filter(
          (h) =>
            presentDays(h, month) > 0 && (h.status !== "archived" || !!h.exitDate),
        )
        .map((h) => h.id)
    : [...new Set<string>(e.horseIds)].filter((id) =>
        s.horses.some((h) => h.id === id),
      );
  if (!targets.length) return {};
  // إسطبلي (G-04، قرار أمجد ٢١ ديسمبر): التكلفة المشتركة تُقسم بأيام وجود كل خيل في الشهر، وخيول مالك الإسطبل تأخذ نصيبها.
  // المصروف المحدد لخيول بعينها يبقى بالتساوي بينها.
  return expenseIsShared(e)
    ? weightedShares(monthlyExpense(e, month), targets.sort().map((id) => [id, presentDays(s.horses.find((h) => h.id === id)!, month)]))
    : shares(monthlyExpense(e, month), targets.sort());
}

/** قسمة مبلغ بالهللة حسب أوزان (أيام). الباقي يذهب لأكبر كسر، وعند التساوي للأسبق في الترتيب، فلا تضيع هللة. */
export function weightedShares(cost: number, weights: [string, number][]) {
  const cents = Math.round(cost * 100), sign = cents < 0 ? -1 : 1, abs = Math.abs(cents);
  const total = weights.reduce((n, [, w]) => n + w, 0);
  if (!(total > 0)) return {};
  const parts = weights.map(([id, w], i) => ({ id, i, base: Math.floor((abs * w) / total), rest: (abs * w) % total }));
  let left = abs - parts.reduce((n, p) => n + p.base, 0);
  for (const p of [...parts].sort((a, b) => b.rest - a.rest || a.i - b.i)) {
    if (left <= 0) break;
    p.base++; left--;
  }
  return Object.fromEntries(parts.map((p) => [p.id, (sign * p.base) / 100]));
}

function feedingItems(s: State, h: Row, month: string) {
  const groups = new Map<string, any>(), days = monthDays(month);
  for (let i = 1; i <= days; i++) {
    const day = `${month}-${String(i).padStart(2, "0")}`;
    if (!horsePresentOn(h, day)) continue;
    for (const f of feedingAtDate(h, day)) {
      if (feedingSkipped(h, f.mealTypeId, day)) continue;
      const monthly = f.frequency === "monthly", legacy = monthly && !f.schedule?.length;
      if (!legacy && !feedingOnDate(f, day)) continue;
      const meal = s.mealTypes.find(m => m.id === f.mealTypeId);
      if(meal?.batchCostFrom && day>=meal.batchCostFrom) continue;
      const rate = meal ? feedingUnitPrice(meal.batchCostFrom ? {...meal,pricePerUnit:meal.legacyFeedPrice} : meal) : 0;
      const key = JSON.stringify([f.mealTypeId, f.quantity, f.frequency || "daily", rate, legacy]);
      const item = groups.get(key) || { name: meal?.name || "صنف غير متاح", unit: meal ? feedingMeasure(meal).unit : "وحدة", quantity: Number(f.quantity), frequency: f.frequency || "daily", count: 0, rate, estimatedSchedule: legacy };
      item.count += legacy ? Number(f.timesPerMonth) / days : 1;
      groups.set(key, item);
    }
  }
  const result=[...groups.values()].map(f => ({ ...f, count: Math.round(f.count * 1e8) / 1e8, amount: money(f.quantity * f.rate * f.count) }));
  const entries=costEntries(s);
  for(const movement of s.inventoryTransactions.filter(t=>t.movementKind==='feeding' && String(t.feedingDate).startsWith(month))) {
    // إسطبلي (مراجعة المحاسب): ما لم يُعَد إلى المخزون يبقى في تكلفته، ولو خرج بتاريخ أسبق وجاء جرد بعده؛ كانت تفاصيله تسقط فلا يطابق مجموعها الإجمالي.
    if(s.inventoryTransactions.some(t=>t.reversalSources?.includes(`${movement.id}:${h.id}`)))continue;
    const meal=s.mealTypes.find(m=>m.id===movement.mealTypeId);
    for(const part of (movement.breakdown||[]).filter((b:Row)=>b.horseId===h.id && b.batchPortions)) {
      // إسطبلي (D-134، الحكم 1): بقيمته وقت الإقفال؛ وتسويته بعده سطر مستقل في شهرها أدناه.
      const quantity=Number(part.quantity),cost=entries.of(`${movement.id}:${h.id}`,movement.feedingDate,Number(part.batchCostCents||0))[0].cents/100;
      result.push({name:meal?.name||movement.mealName,unit:part.feedingUnit,quantity,frequency:'recorded',count:1,
        rate:quantity?cost/quantity:0,amount:cost,
        batchPortions:structuredClone(part.batchPortions),purchaseUnit:meal?.unit||movement.unit,uncostedQuantity:Number(part.uncostedQuantity||0),feedingDate:movement.feedingDate});
    }
  }
  for(const correction of s.inventoryTransactions.filter(t=>t.batchCorrection?.settlementDate?.startsWith(month))) {
    for(const change of correction.batchCorrection.changes.filter((x:Row)=>x.horseId===h.id && x.closedPeriod)) {
      result.push({name:'تسوية تكلفة تغذية سابقة',unit:'تسوية',quantity:1,frequency:'recorded',count:1,rate:(change.valueCents-change.previousCents)/100,amount:(change.valueCents-change.previousCents)/100});
    }
  }
  return result;
}

export function horseCost(s: State, h: Row, month: string, asOf = businessDay(new Date().toISOString())) {
  s=accountingView(s); h=s.horses.find(x=>x.id===h.id)||h;
  const period = s.financialPeriods?.find((p) => p.id === month && p.closed && p.summary);
  if (period) {
    const f = period.summary.horses.find((r: Row) => r.id === h.id);
    return {
      food: Number(f?.food || 0),
      other: Number(f?.other || 0),
      total: Number(f?.total || 0),
      days: Number(f?.days || 0),
      foodItems: (f?.foodItems || []) as any[],
      expenseItems: (f?.expenseItems || []) as {
        name: string;
        frequency: string;
        shared: boolean;
        monthlyTotal: number;
        amount: number;
      }[],
      missingFeed: (f?.missing || []) as string[],
    };
  }
  const days = presentDays(h, month);
  const foodItems = feedingItems(s, h, month);
  const expenseItems = s.expenses
    .filter((e) => !isFeedPurchase(s, e) && !(ownerExpense(e) && !privateInMonth(h, month)))
    .map((e) => ({
      name: e.name,
      frequency: e.frequency,
      shared: expenseIsShared(e),
      monthlyTotal: monthlyExpense(e, month),
      amount: expenseShares(s, e, month)[h.id] || 0,
    }))
    .filter((e) => e.amount !== 0);
  // إسطبلي: الخصم اليومي يُسجَّل بعد انتهاء اليوم في الرياض. تُراجع الأيام المنقضية فقط.
  const yesterday = previousFeedingDay(asOf);
  const monthLast = `${month}-${String(monthDays(month)).padStart(2,"0")}`;
  const requiredThrough = yesterday < monthLast ? yesterday : monthLast;
  const missingFeed = [
    ...foodItems.filter(f=>f.uncostedQuantity>0).map(f=>`تكلفة دفعة غير مكتملة: ${f.name}`),
    ...foodItems.filter(f=>f.frequency!=='recorded' && f.quantity>0 && !(f.rate>0)).map(f=>`سعر تغذية سابق غير مسجل: ${f.name}`),
    ...s.mealTypes.filter(m=>m.batchCostFrom && m.batchCostFrom.slice(0,7)<=month &&
      h.feeding?.some((f:Row)=>f.mealTypeId===m.id) && !m.autoFeedingFrom).map(m=>`خصم التغذية غير مفعل: ${m.name}`),
    ...s.mealTypes.filter(m=>requiredThrough >= `${month}-01` && m.batchCostFrom && m.batchCostFrom.slice(0,7)<=month && m.autoFeedingFrom && m.autoFeedingFrom<=requiredThrough &&
      h.feeding?.some((f:Row)=>f.mealTypeId===m.id) && (!m.autoFeedingThrough || m.autoFeedingThrough<requiredThrough))
      .map(m=>`التغذية المسجلة لا تغطي كامل الفترة: ${m.name}`),
    ...new Set(
      s.expenses
        .filter(
          (e) =>
            isFeedPurchase(s, e) &&
            monthlyExpense(e, month) > 0 &&
            // إسطبلي (العطل 50، D-014 وD-131): شراء الإسطبل صنفًا لا يجعل تكلفة كل خيل ناقصة: التكلفة بما استهلكه الخيل، ومن لا يأكل الصنف لا
            // ينقصه شيء. يبقى التنبيه لفاتورة على خيل محدد ليس الصنف في برنامجه.
            !expenseIsShared(e) && e.horseIds?.includes(h.id),
        )
        .map((e) => expenseFeedMeal(e, s.mealTypes))
        .filter(
          (m) =>
            m && m.itemKind!=="supply" &&
            !h.feeding?.some(
              (f: any) => f.mealTypeId === m.id && Number(f.quantity) > 0,
            ),
        )
        .map((m) => m!.name as string),
    ),
  ];
  const food = money(
    foodItems.reduce((sum: number, f: any) => sum + f.amount, 0),
  );
  const other = money(expenseItems.reduce((sum, e) => sum + e.amount, 0));
  return {
    food,
    other,
    total: money(food + other),
    days,
    foodItems,
    expenseItems,
    missingFeed,
  };
}

export function costs(s: State, month: string) {
  s=accountingView(s);
  const closed = s.financialPeriods?.find((p) => p.id === month && p.closed && p.summary);
  if (closed) {
    const f = closed.summary;
    return {
      feeding: Number(f.feeding),
      other: Number(f.other),
      total: Number(f.total),
      collected: Number(f.collected),
      expected: Number(f.expected),
      balance: money(f.collected - f.total),
      purchases: Number(f.purchases),
    };
  }
  const feeding = money(
    s.horses.reduce(
      (sum, h) =>
        sum +
        money(
          feedingItems(s, h, month).reduce(
            (subtotal: number, f: any) => subtotal + f.amount,
            0,
          ),
        ),
      0,
    ),
  );
  const other = money(
    s.expenses
      .filter((e) => !isFeedPurchase(s, e))
      .reduce((sum, e) => sum + monthlyExpense(e, month), 0),
  );
  // A recurring feed budget is covered by actual purchase invoices for that item.
  // Count the higher of the budget and invoices, never both on top of each other.
  const purchaseGroups = new Map<string, { plan: number; invoices: number }>();
  for (const e of s.expenses.filter((e) => isFeedPurchase(s, e) && !e.purchaseAdjustment)) {
    const key = expenseFeedMeal(e, s.mealTypes)?.id || e.id,
      g = purchaseGroups.get(key) || { plan: 0, invoices: 0 };
    if (e.frequency === "once") g.invoices += monthlyExpense(e, month);
    else g.plan += monthlyExpense(e, month);
    purchaseGroups.set(key, g);
  }
  const purchases = money(
    s.expenses.filter(e => e.purchaseAdjustment === true).reduce((n,e)=>n+monthlyExpense(e,month),0) + [...purchaseGroups.values()].reduce(
      // إسطبلي (D-134، الحكم 3): وفاتورة صُحّحت وتسويتها في شهر مقفل قد يبقى منها في شهرها مبلغ سالب.
      (n, g) => n + (g.plan ? Math.max(g.plan, g.invoices) : g.invoices),
      0,
    ),
  );
  const collected = receiptsTotal(ownerReceipts(s, month));
  return {
    feeding,
    other,
    total: money(feeding + other),
    collected,
    purchases,
  };
}
