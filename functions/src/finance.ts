import { stockWindow } from "./stock-values";
import { freeItem } from "./feed-valuation";
import { recordedConsumption } from "./recorded-consumption";
import { accountingView } from './accounting-boundary';
import { money, nextMonth } from "./domain";
import type { State, Row } from "./domain";
import {
  costs,
  horseCost,
  monthlyExpense,
  isFeedPurchase,
  coveredFeedPlan,ownerExpense,
} from "./estimates";
import { businessDay } from "./dates";
import { ALL_OWNERS, horseAccount, incurredExpense, monthOwnership, ownerViews } from "./accounts";
import { stayDays, billingStartDay } from "./boarding";
import { activeReceipt, receiptCash, visitorCash, visitorRevenue } from "./receipt-cash";
import { chargeReversals, serviceRevenue } from "./services";
import { priorBoardingRevenue, priorServicesRevenue } from "./prior-boarding";

const collected = activeReceipt;
export const NO_FEEDING_PLAN = "برنامج التغذية غير مسجل";
/** إسطبلي (الجولة ٢٦): مجموع بنود الإيواء في الكشف التي شهر دورتها هو الشهر المطلوب. */
export function boardingRevenue(items: { kind: string; cycleKey?: string; dueDate: string; amount: number }[], month: string) {
  return money(items.filter((x) => x.kind === "boarding" && String(x.cycleKey || x.dueDate).slice(0, 7) === month)
    .reduce((n, x) => n + x.amount, 0));
}
const day = businessDay;
export function cashCategory(e: Record<string, any>) {
  if (e.expenseKind === "feed_purchase") return "inventory";
  if (e.expenseCategory === "salary") return "salary";
  if (e.expenseCategory === "other") return "other";
  return /راتب|رواتب|salary|payroll/i.test(e.name || e.expenseName || "") ? "salary" : "other";
}
export function monthEnd(month: string) {
  monthlyExpense({ id: "validation", cost: 0 }, month); // Shared month validation.
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}
export function boardingPart(i: Row) {
  return money(
    Math.max(
      0,
      Number(
        i.boardingFee ??
          Number(i.amount || 0) -
            (i.expenseShares || []).reduce(
              (sum: number, e: any) => sum + Number(e.amount || 0),
              0,
            ),
      ),
    ),
  );
}
export function expensePaid(s: State, expenseId: string, period: string) {
  s=accountingView(s);
  return money(
    s.expensePayments
      .filter(
        (p) =>
          p.expenseId === expenseId &&
          p.period === period &&
          p.status !== "void",
      )
      .reduce((sum, p) => sum + Number(p.amount), 0),
  );
}
export function expensePlan(s: State, expense: Row, period: string) {
  const record = expensePeriodState(s, period).expenses.find(
    (e) => e.id === expense.id,
  );
  return record ? monthlyExpense(record, period) : 0;
}
/** Historic definitions stay frozen; later settlements remain visible in the payable ledger. */
export function expensePeriodState(s: State, period: string): State {
  s=accountingView(s);
  const basis = s.financialPeriods?.find(
    (p) => p.id === period && p.closed,
  )?.basis;
  return basis
    ? accountingView({ ...s, ...basis, expensePayments: s.expensePayments, income: s.income })
    : s;
}
export function horseFinance(s: State, h: Row, month: string) {
  s=monthOwnership(accountingView(s),month); h=s.horses.find(x=>x.id===h.id)||h;
  const closed = s.financialPeriods?.find((p) => p.id === month && p.closed);
  if (closed) {
    const row = closed.summary.horses.find((r: Row) => r.id === h.id);
    if (row) return historicalHorse(row,closed.summary.reportVersion) as ReturnType<typeof calculateHorseFinance>;
    // إسطبلي (الجولة ٣١، م١٠): الملخص المقفل لا يحوي الخيل، فصفّه صفري صريح. كان يُحسب بنسخة «الخروج 0001-01-01»، لكن الكشف
    // يعيد قراءة الخيل الحي (horseAccount)، فيظهر متبقٍ لا يحويه التقرير المقفل.
    return closedAbsentHorse(calculateHorseFinance(
      { ...s, financialPeriods: [] },
      { ...h, status: "archived", exitDate: "0001-01-01" },
      month,
    ));
  }
  return calculateHorseFinance(s, h, month);
}
function calculateHorseFinance(s: State, h: Row, month: string, consumption = recordedConsumption(s,month), asOf?:string) {
  const end = monthEnd(month);
  const start = `${month}-01`;
  const archived = h.status === "archived";
  const privateHorse =
    h.status === "private" || (archived && h.previousStatus === "private");
  const active = stayDays(h, month) > 0 && (!archived || !!h.exitDate);
  const c = horseCost(s, h, month, asOf);
  const food = (consumption.horseCents[h.id] || 0)/100,
    other = active ? c.other : 0;
  const total = money(food + other);
  const receipts = s.income.filter((i) => i.horseId === h.id && collected(i));
  const cash = money(
    receiptCash(s).filter(i => i.horseId === h.id)
      .filter((i) => day(i.collectedAt).slice(0, 7) === month)
      .reduce((n, i) => n + Number(i.amount || 0), 0),
  );
  // إسطبلي (الجولة ٢٦، ح-1): إيراد الإيواء = بنود الإيواء في كشف الخيل لشهر دورتها. يبدأ من بداية الاحتساب
  // لا من تاريخ الدخول، فيساوي ما حُسب على المالك بالهللة (قائمة الدخل، دخل الخيل، التقرير، التصدير، النسخة المحفوظة).
  const account = horseAccount(s, h, end, end, ALL_OWNERS);
  const expected = active && !privateHorse ? boardingRevenue(account.items, month) : 0;
  const projectedExpenses: Row[] = (h.accountExtras || []).filter((x: Row) =>
    x.incurredAt && day(x.incurredAt).slice(0,7) === month && !s.expenses.some(e => e.id === x.expenseId));
  const recoveredExpected =
    !privateHorse
      ? money(
          s.expenses
            .filter(
              (e) =>
                !isFeedPurchase(s, e) &&
                e.frequency === "once" &&
                monthlyExpense(e, month) > 0,
            )
            .reduce((sum, e) => sum + Number(e.allocations?.[h.id] || 0),
              projectedExpenses.reduce((n,x) => n + Number(x.amount), 0)),
        )
      : 0;
  const dueEnd =
    archived && h.exitDate ? [end, day(h.exitDate)].sort()[0] : end;
  // dueDate is the next unpaid cycle. Paid receipts after the selected cut-off
  // restore historical debt without counting an already-paid cycle twice.
  const unpaid = new Map<string, number>();
  let due = day(h.dueDate),
    cycles = 0;
  while (
    !privateHorse &&
    /^\d{4}-\d{2}-\d{2}$/.test(due) &&
    due <= dueEnd &&
    cycles++ < 1200
  ) {
    unpaid.set(due, Number(h.boardingFee || 0));
    try {
      due = nextMonth(due);
    } catch {
      break;
    }
  }
  for (const i of receipts) {
    const d = day(i.dueDate);
    if (d && d <= dueEnd) {
      if (day(i.collectedAt) > end) unpaid.set(d, boardingPart(i));
      else unpaid.delete(d);
    }
  }
  const boardingOutstanding = money(
    [...unpaid.values()].reduce((n, value) => n + value, 0),
  );
  const extrasOutstanding = money(
    s.expenses
      .filter(
        (e) =>
          e.frequency === "once" && day(e.incurredAt || e.createdAt) <= end,
      )
      .reduce((sum, e) => {
        const amount = Number(e.allocations?.[h.id] || 0);
        if (!amount) return sum;
        const paidBeforeEnd = receipts.some(
          (i) =>
            day(i.collectedAt) <= end &&
            i.expenseShares?.some((x: any) => x.expenseId === e.id),
        );
        if (paidBeforeEnd) return sum;
        const paidAfterEnd = receipts.some(
          (i) =>
            day(i.collectedAt) > end &&
            i.expenseShares?.some((x: any) => x.expenseId === e.id),
        );
        return (
          sum +
          (!e.collectedHorseIds?.includes(h.id) || paidAfterEnd ? amount : 0)
        );
      }, 0),
  );
  const missing = active ? [...c.missingFeed] : [];
  if (active && !h.feeding?.some((f: any) => Number(f.quantity) > 0))
    missing.push(NO_FEEDING_PLAN);
  if (
    active &&
    h.feeding?.some(
      (f: any) =>
        !s.mealTypes.some(
          (m) => m.id === f.mealTypeId && (Number(m.pricePerUnit) > 0 || freeItem(m)),
        ),
    )
  )
    missing.push("سعر أحد أصناف التغذية غير مسجل");
  // Services are customer revenue like boarding: monthly on their month, per-use on their date.
  // إسطبلي (الجولة ٣٢، C-01): رسوم عدم حضور أُلغيت بعد إقفال شهرها تُطرح في شهر إلغائها، ولو خرج الخيل قبله.
  const serviceExpected = privateHorse ? 0
    : money((active ? serviceRevenue(h, month, billingStartDay(h, s.income)) : 0) - chargeReversals(h, month));
  // إسطبلي (الجولة ٣٠، ق-1): «رسوم إيواء عن أشهر سابقة»: رسوم أشهر مقفلة يطالب بها الكشف، تُعترف في هذا الشهر سطرًا مستقلًا،
  // والتقارير المقفلة كما حُفظت. جزء من دخل الخيل وإيرادات الشهر، فالرئيسية والتقرير وكشف المالك على رقم واحد.
  const priorBoarding = privateHorse ? 0 : priorBoardingRevenue(h, account.items, month);
  // إسطبلي (الجولة ٣١، م٤): «خدمات عن أشهر سابقة» سطر مستقل للخدمات الشهرية عن الأشهر المقفلة نفسها (الخدمة الشهرية تتبع الإيواء).
  const priorServices = privateHorse ? 0 : priorServicesRevenue(h, account.items, month);
  const revenue = money(expected + serviceExpected + priorBoarding + priorServices);
  // إسطبلي (مراجعة الدفعة أ، D-025 وT-121): «المتبقي حتى نهاية الشهر» في التقرير بقاعدة بطاقة الخيل ورئيسية مالكه: ما موعده بعد نهاية الشهر
  // خارجه، إلا مصروفًا على المالك وقع فعلًا (G-06). كان التقرير يضيف خدمات موعدها أول الشهر التالي (برق 2,420 وبطاقته 1,920).
  // إسطبلي (الجولة الخامسة، البند 18، D-021): خيل انتقلت ملكيته: المتبقي والدفعة المقدّمة هنا لمالكه الحالي كبطاقته وورقة «الخيل»، ولكل مالك سابق
  // حصته باسمه (`previousOwners`)، ومجموع الملخص يضمهما. كان كشف الخيل كله، فتغطي مقدّمة القديم ما على الجديد (برهان 0 بدل 1,200).
  const inMonth = (items: typeof account.items) => items.filter((x) => x.dueDate <= end || incurredExpense(x, end));
  const [mine, ...previous] = ownerViews(s, h).map((view) => ({ ...view, account: horseAccount(s, h, end, end, view.key) }));
  const previousOwners = previous.map((x) => ({ ownerId: x.id, ownerName: x.name, outstanding: money(inMonth(x.account.items).reduce((n, i) => n + i.remaining, 0)), credit: x.account.credit }))
    .filter((x) => x.outstanding > 0 || x.credit > 0);
  const ledgerItems = inMonth(mine.account.items);
  const ledgerBoarding = account
    ? money(
        ledgerItems
          .filter((x) => x.kind === "boarding")
          .reduce((n, x) => n + x.remaining, 0),
      )
    : boardingOutstanding;
  // إسطبلي (الجولة ٢٧، إصلاح البند ٤): «رصيد سابق» صف مستقل باسمه، لا يُخلط بالخدمات والمصروفات.
  const ledgerExtras = account
    ? money(
        ledgerItems
          .filter((x) => x.kind !== "boarding" && x.kind !== "opening")
          .reduce((n, x) => n + x.remaining, 0),
      )
    : extrasOutstanding;
  const ledgerOpening = account
    ? money(ledgerItems.filter((x) => x.kind === "opening").reduce((n, x) => n + x.remaining, 0))
    : 0;
  return {
    id: h.id,
    name: h.name,
    ownerId: h.ownerId || "",
    ownerName: h.ownerName || "",
    privateHorse,
    active,
    expected,
    recoveredExpected,
    serviceExpected,
    priorBoarding,
    priorServices,
    revenue,
    food,
    horseFeed:(consumption.byHorse[h.id]?.feed || 0)/100,
    horseSupply:(consumption.byHorse[h.id]?.supply || 0)/100,
    other,
    total,
    margin: money(revenue - total),
    cash,
    boardingOutstanding: ledgerBoarding,
    extrasOutstanding: ledgerExtras,
    openingOutstanding: ledgerOpening,
    outstanding: money(ledgerBoarding + ledgerExtras + ledgerOpening),
    advanceCredit: mine.account.credit,
    ...(previousOwners.length ? { previousOwners } : {}),
    overdueCycles: account
      ? mine.account.items.filter(
          (x) => x.kind === "boarding" && x.remaining > 0 && x.dueDate < start,
        ).length
      : [...unpaid.keys()].filter((d) => d < start).length,
    missing: [...new Set(missing)],
    complete: missing.length === 0,
    foodItems: active ? c.foodItems : [],
    expenseItems: active ? c.expenseItems : [],
    days: c.days,
  };
}
/** صف صفري لخيل غائب عن ملخص شهر مقفل: كل رقم صفر، بلا بنود ولا نواقص. */
function closedAbsentHorse(f: ReturnType<typeof calculateHorseFinance>): ReturnType<typeof calculateHorseFinance> {
  const zero = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, typeof v === "number" ? 0 : Array.isArray(v) ? [] : v]));
  return { ...zero, active: false, complete: true } as ReturnType<typeof calculateHorseFinance>;
}
function historicalHorse(row:Row,version:unknown) {
  if(version===2 || !row.recoveredExpected) return row;
  const charge=Number(row.recoveredExpected);
  return {...row,revenue:money(row.revenue-charge),other:money(row.other-charge),total:money(row.total-charge)};
}
export function financialSummary(s: State, month: string, asOf = businessDay(new Date().toISOString())) {
  s=accountingView(s);
  const closed = s.financialPeriods?.find((p) => p.id === month && p.closed);
  if (closed) {
    const f=closed.summary, charge=Number(f.recoveries || 0);
    if(f.reportVersion===2 || !charge) return f as ReturnType<typeof calculateSummary>;
    return {...f,revenue:money(f.revenue-charge),total:money(f.total-charge),other:money(f.other-charge),
      horses:f.horses.map((h:Row)=>historicalHorse(h,f.reportVersion))} as ReturnType<typeof calculateSummary>;
  }
  return calculateSummary(monthOwnership(s, month), month, asOf);
}
function calculateSummary(s: State, month: string, asOf:string) {
  const consumption = recordedConsumption(s,month);
  const rows = s.horses.map((h) => calculateHorseFinance(s,h,month,consumption,asOf));
  const base = costs(s, month);
  const recoveries = money(rows.reduce((n, h) => n + h.recoveredExpected, 0));
  const expected = money(rows.reduce((n, h) => n + h.expected, 0));
  const services = money(rows.reduce((n, h) => n + (h.serviceExpected || 0), 0));
  const priorBoarding = money(rows.reduce((n, h) => n + (h.priorBoarding || 0), 0));
  const priorServices = money(rows.reduce((n, h) => n + (h.priorServices || 0), 0));
  const revenue = money(expected + services + priorBoarding + priorServices);
  const other = money(base.other - recoveries);
  const total = money(consumption.feed + consumption.manual + consumption.countDifference + other);
  const paid = money(
    s.expensePayments
      .filter((p) => p.status !== "void" && day(p.paidAt).slice(0, 7) === month)
      .reduce((sum, p) => sum + Number(p.amount), 0),
  );
  const plannedPayments = money(base.other + base.purchases);
  const paidBy = { inventory: 0, salary: 0, other: 0 };
  for (const p of s.expensePayments.filter(
    (p) => p.status !== "void" && day(p.paidAt).slice(0, 7) === month,
  )) {
    const source = s.expenses.find((e) => e.id === p.expenseId);
    const category =
      p.cashCategory ||
      cashCategory({
        ...source,
        ...p,
        expenseKind:
          source && isFeedPurchase(s, source)
            ? "feed_purchase"
            : p.expenseKind || source?.expenseKind,
      });
    paidBy[
      category === "inventory"
        ? "inventory"
        : category === "salary"
          ? "salary"
          : "other"
    ] += Number(p.amount || 0);
  }
  const previousOutstanding = (h: (typeof rows)[number]) => (h.previousOwners || []).reduce((n, x) => n + x.outstanding, 0);
  const outstanding = money(rows.reduce((n, h) => n + h.outstanding + previousOutstanding(h), 0));
  return {
    month,
    reportVersion:2,
    // إسطبلي (D-110): «visitors» إيراد الزوار بشهر الموعد، و«visitorCash» المقبوض منهم بتاريخ الدفع.
    visitors:visitorRevenue(s,month),
    visitorCash:visitorCash(s,month),
    consumption,
    invoicePurchases:money(s.expenses.filter(e=>e.frequency==="once" && isFeedPurchase(s,e) &&
      day(e.incurredAt || e.createdAt).startsWith(month) && day(e.incurredAt || e.createdAt)>=(e.accountingStartDate || "")).reduce((n,e)=>n+Number(e.cost),0)),
    ...stockWindow(s,month),
    salary:money(s.expenses.filter(e=>!isFeedPurchase(s,e) && !ownerExpense(e) && e.expenseCategory==="salary").reduce((n,e)=>n+monthlyExpense(e,month),0)),
    expected,
    recoveries,
    services,
    priorBoarding,
    priorServices,
    revenue,
    collected: base.collected,
    feeding: money(rows.reduce((n, h) => n + h.food, 0)),
    other,
    unallocatedOperating: money(
      other - rows.reduce((sum, h) => sum + h.other, 0),
    ),
    total,
    purchases: base.purchases,
    plannedPayments,
    fundingBalance: money(revenue + recoveries - plannedPayments),
    paid,
    inventoryPaid: money(paidBy.inventory),
    salaryPaid: money(paidBy.salary),
    otherPaid: money(paidBy.other),
    operatingBalance: money(revenue - total),
    cashBalance: money(base.collected - paid),
    outstanding,
    debtCount: rows.filter((h) => h.outstanding > 0 || previousOutstanding(h) > 0).length,
    lossCount: rows.filter((h) => h.active && !h.privateHorse && h.margin < 0)
      .length,
    incompleteCount: rows.filter((h) => h.active && !h.complete).length,
    expensePaymentCount: s.expensePayments.filter(
      (p) => p.status !== "void" && day(p.paidAt).slice(0, 7) === month,
    ).length,
    unpaidExpenseCount: s.expenses.filter(
      (e) =>
        !coveredFeedPlan(s, e, month) &&
        monthlyExpense(e, month) > expensePaid(s, e.id, month),
    ).length,
    horses: rows,
  };
}

/** نتيجة الشهر المعتمدة. يُحتسب المخزون عند صرفه، وتسويات الزوار في شهر قيدها. */
export function monthMovement(state:State,month:string,summary=financialSummary(state,month)){
  // إسطبلي (D-110): الإيراد بشهر الموعد. تقرير مقفل قبل D-110 حفظ «visitors» نقدًا، ويبقى كما حُفظ.
  const saved=state.financialPeriods.find(p=>p.id===month && p.closed)?.summary;
  const visitors=saved?.visitors ?? visitorRevenue(state,month);
  const visitorCashIn=saved ? (saved.visitorCash ?? saved.visitors ?? visitorCash(state,month)) : visitorCash(state,month);
  // إسطبلي (D-017، قرار أمجد ٢١ ديسمبر): «مصروفات على المالك» تكلفة ومعها استرداد بنفس المبلغ، فصافي الإسطبل صفر.
  const recoveries=money(Number(summary.recoveries || 0));
  const revenue=money(summary.revenue+visitors+recoveries);
  const cost=money(summary.other+recoveries+(summary.consumption?.feed??0)+(summary.consumption?.manual??0)+(summary.consumption?.countDifference??0));
  return {visitors,visitorCash:visitorCashIn,recoveries,recoveriesIncluded:true,revenue,cost,net:summary.consumption && !summary.consumption.incomplete?money(revenue-cost):null};
}