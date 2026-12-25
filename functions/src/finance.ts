import { stockWindow } from "./stock-values";
import { freeItem } from "./feed-valuation";
import { recordedConsumption } from "./recorded-consumption";
import { accountingView } from './accounting-boundary';
import { money } from "./domain";
import type { State, Row } from "./domain";
import {
  costs,
  horseCost,
  monthlyExpense,
  isFeedPurchase,
  coveredFeedPlan,ownerExpense,
} from "./estimates";
import { businessDay, lastDayOf, purchasePeriod } from "./dates";
import { ALL_OWNERS, billedExpenses, horseAccount, monthOwnership, ownerViews } from "./accounts";
import { ownerReceipts, receiptsTotal, visitorCash, visitorRevenue } from "./receipt-cash";
import { revenueOfMonth } from "./prior-boarding";
import { absentFrom, monthState, presentDays, privateInMonth } from "./month-state";
import { monthBalance, monthView } from "./month-balance";

export const NO_FEEDING_PLAN = "برنامج التغذية غير مسجل";
const LAST_DAY = "9999-12-31";
const day = businessDay;
export function cashCategory(e: Record<string, any>) {
  if (e.expenseKind === "feed_purchase") return "inventory";
  if (e.expenseCategory === "salary") return "salary";
  if (e.expenseCategory === "other") return "other";
  return /راتب|رواتب|salary|payroll/i.test(e.name || e.expenseName || "") ? "salary" : "other";
}
export function monthEnd(month: string) {
  monthlyExpense({ id: "validation", cost: 0 }, month); // Shared month validation.
  return lastDayOf(month);
}
/** شهر المصروف الذي تخصه الدفعة: ما حُفظ معها، وشراء المخزون شهر تاريخه (D-134، الحكم 5). */
export const paymentPeriod = (p: Row) => p.stockTransactionId ? purchasePeriod(p.paidAt) : String(p.period || "");
export function expensePaid(s: State, expenseId: string, period: string) {
  s=accountingView(s);
  return money(
    s.expensePayments
      .filter(
        (p) =>
          p.expenseId === expenseId &&
          paymentPeriod(p) === period &&
          p.status !== "void",
      )
      .reduce((sum, p) => sum + Number(p.amount), 0),
  );
}
export function expensePlan(s: State, expense: Row, period: string) {
  const record = monthState(s, period).expenses.find(
    (e) => e.id === expense.id,
  );
  return record ? monthlyExpense(record, period) : 0;
}
/** إسطبلي (D-139): ما دُفع للمورد فعلًا من فاتورة شراء آجل، بلا الملغى. */
export function supplierPaid(s: State, expenseId: string) {
  return money(s.expensePayments.filter((p) => p.expenseId === expenseId && p.status !== "void").reduce((n, p) => n + Number(p.amount), 0));
}
/** فاتورة الشراء الآجل كما هي الآن: إجماليها الصحيح (آخر تصحيح، ولو كان شهرها مقفلًا) وما دُفع منه والباقي. قاعدة واحدة للسداد والقوائم والتقارير وكل المستخدمين. */
export function supplierBill(s: State, bill: Row) {
  const purchase = s.inventoryTransactions.find((t) => t.id === bill.stockTransactionId), latest = s.inventoryTransactions.find((t) => t.id === purchase?.latestCorrectionId);
  const total = money(Number(latest?.correctedTotal ?? purchase?.total ?? bill.cost)), paid = supplierPaid(s, bill.id);
  return { bill, period: purchasePeriod(bill.incurredAt), total, paid, remaining: money(Math.max(0, total - paid)) };
}
/** فاتورة آجلة لها متابعة سداد. تسوية تصحيحها في شهر لاحق ليست مبلغًا آخر يُسدَّد: هي داخل إجمالي الفاتورة. */
export const isSupplierBill = (e: Row) => !!e.payLater && !!e.stockTransactionId && !e.purchaseAdjustment;
/** ما لم يُسدد من فواتير الشراء الآجل، الأقدم أولًا. */
export const supplierDues = (s: State) => s.expenses.filter(isSupplierBill).map((bill) => supplierBill(s, bill)).filter((x) => x.remaining > 0)
  .sort((a, b) => String(a.bill.incurredAt).localeCompare(String(b.bill.incurredAt)));
export function horseFinance(s: State, h: Row, month: string) {
  const closed = accountingView(s).financialPeriods?.find((p) => p.id === month && p.closed);
  s=closed?.summary ? monthOwnership(accountingView(s),month) : monthView(s,month); h=s.horses.find(x=>x.id===h.id)||h;
  // إسطبلي (T-132 ب): شهر الموظف مقفل بلا ملخص، فيُحسب من لقطته. وخيل سُجّل بعد الإقفال (ليس فيها) صفّه صفري تحت كصفّه عند مالك الإسطبل.
  if (closed && !closed.summary && s.horses.some((x) => x.id === h.id)) return calculateHorseFinance(s, h, month);
  if (closed) {
    const row = closed.summary?.horses.find((r: Row) => r.id === h.id);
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
/** إسطبلي (العطل 104، P-008): أرقام الشهر في بطاقة مالك الخيل ووكيله: بنود كشفه هو. `horseFinance` دخل الخيل كله من كل ملاكه، وهو رقم الإدارة؛ فكان المالك الجديد يرى
 *  «الخدمات 95.50» وهي على السابق وكشفه 0.00. خيل لم تنتقل ملكيته: كما هو. */
export function ownerMonthFigures<F extends ReturnType<typeof horseFinance>>(s: State, h: Row, month: string, f: F): F {
  if (f.privateHorse || !h.priorOwnerShares) return f;
  const view = monthView(s, month), items = horseAccount(view, view.horses.find((x) => x.id === h.id) || h, LAST_DAY, monthEnd(month)).items;
  const of = (kind: string) => money(items.filter((x) => x.kind === kind && x.month === month).reduce((n, x) => n + x.amount, 0));
  return { ...f, expected: of("boarding"), serviceExpected: of("service"), recoveredExpected: of("expense"), priorBoarding: 0, priorServices: 0 };
}
function calculateHorseFinance(s: State, h: Row, month: string, consumption = recordedConsumption(s,month), asOf = businessDay(new Date().toISOString())) {
  const end = monthEnd(month);
  const archived = h.status === "archived";
  const privateHorse = privateInMonth(h, month);
  const active = presentDays(h, month) > 0 && (!archived || !!h.exitDate);
  const c = horseCost(s, h, month, asOf);
  const food = (consumption.horseCents[h.id] || 0)/100,
    // إسطبلي (مراجعة المحاسب، 10): مصروف على خيل بعينه يبقى في صافيه ولو خرج: كان يختفي، فمجموع «صافي كل خيل» لا يساوي صافي الشهر. والمشترك مقسوم بأيام الوجود أصلًا.
    other = c.other;
  const total = money(food + other);
  const cash = receiptsTotal(ownerReceipts(s, month).filter((i) => i.horseId === h.id));
  // إسطبلي (الجولة ٢٦، ح-1): إيراد الإيواء = بنود الإيواء في كشف الخيل لشهر دورتها. يبدأ من بداية الاحتساب
  // لا من تاريخ الدخول، فيساوي ما حُسب على المالك بالهللة (قائمة الدخل، دخل الخيل، التقرير، التصدير، النسخة المحفوظة).
  // إسطبلي (الجولة ٣٠، ق-1): «رسوم إيواء عن أشهر سابقة»: رسوم أشهر مقفلة يطالب بها الكشف، تُعترف في هذا الشهر سطرًا مستقلًا،
  // والتقارير المقفلة كما حُفظت. ومعها «خدمات عن أشهر سابقة» للخدمات الشهرية عن الأشهر نفسها (الجولة ٣١، م٤).
  // إسطبلي (D-134، الحكمان 1 و4): من المطالبة الحالية كلها (LAST_DAY)، فمجموع الأشهر هو الكشف.
  const { boarding: expected, services: serviceExpected, priorBoarding, priorServices } = revenueOfMonth(h, horseAccount(s, h, LAST_DAY, end, ALL_OWNERS).items, month);
  const revenue = money(expected + serviceExpected + priorBoarding + priorServices);
  const recoveredExpected = money(billedExpenses(s, h).filter((x) => x.incurredAt.slice(0, 7) === month).reduce((n, x) => n + Number(x.amount), 0));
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
  // إسطبلي (مراجعة الدفعة أ، D-025 وT-121): «المتبقي حتى نهاية الشهر» في التقرير بقاعدة بطاقة الخيل ورئيسية مالكه: ما موعده بعد نهاية الشهر
  // خارجه، إلا مصروفًا على المالك وقع فعلًا (G-06). كان التقرير يضيف خدمات موعدها أول الشهر التالي (برق 2,420 وبطاقته 1,920).
  // إسطبلي (الجولة الخامسة، البند 18، D-021): خيل انتقلت ملكيته: المتبقي والدفعة المقدّمة هنا لمالكه الحالي كبطاقته وورقة «الخيل»، ولكل مالك سابق
  // حصته باسمه (`previousOwners`)، ومجموع الملخص يضمهما. كان كشف الخيل كله، فتغطي مقدّمة القديم ما على الجديد (برهان 0 بدل 1,200).
  // إسطبلي (D-134، الحكم 8): وما «وقع» يُقاس بالأقدم من اليوم ونهاية الشهر: فاتورة 28/12 مسجلة 24/12 لا تدخل قبل يومها (كان التقرير 3,400 والبطاقة 3,000).
  const [mine, ...previous] = ownerViews(s, h).map((view) => ({ ...view, balance: monthBalance(s, h, month, asOf, view.key) }));
  const previousOwners = previous.map((x) => ({ ownerId: x.id, ownerName: x.name, outstanding: x.balance.total, credit: x.balance.credit }))
    .filter((x) => x.outstanding > 0 || x.credit > 0);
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
    // إسطبلي (الجولة ٢٧، إصلاح البند ٤): «رصيد سابق» صف مستقل باسمه، لا يُخلط بالخدمات والمصروفات.
    boardingOutstanding: mine.balance.boarding,
    extrasOutstanding: money(mine.balance.services + mine.balance.expenses),
    openingOutstanding: mine.balance.opening,
    outstanding: mine.balance.total,
    advanceCredit: mine.balance.credit,
    ...(previousOwners.length ? { previousOwners } : {}),
    overdueCycles: mine.balance.overdueCycles,
    missing: [...new Set(missing)],
    complete: missing.length === 0,
    foodItems: c.foodItems,
    expenseItems: c.expenseItems,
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
  const closed = s.financialPeriods?.find((p) => p.id === month && p.closed && p.summary);
  if (closed) {
    const f=closed.summary, charge=Number(f.recoveries || 0);
    if(f.reportVersion===2 || !charge) return f as ReturnType<typeof calculateSummary>;
    return {...f,revenue:money(f.revenue-charge),total:money(f.total-charge),other:money(f.other-charge),
      horses:f.horses.map((h:Row)=>historicalHorse(h,f.reportVersion))} as ReturnType<typeof calculateSummary>;
  }
  return calculateSummary(monthView(s, month), month, asOf, s);
}
/** عدد مصروفات الشهر غير المسددة في نهايته: سداد بتاريخ بعده لم يقع حين أُقفل. */
function unpaidExpenses(s: State, month: string) {
  const paidByEnd = { ...s, expensePayments: s.expensePayments.filter((p) => day(p.paidAt) <= monthEnd(month)) };
  return s.expenses.filter((e) => isSupplierBill(e) ? purchasePeriod(e.incurredAt) === month && supplierBill(paidByEnd, e).remaining > 0
    : !e.payLater && !coveredFeedPlan(s, e, month) && monthlyExpense(e, month) > expensePaid(paidByEnd, e.id, month)).length;
}
/** `live`: الحالة الحالية، لقيمة المخزون: تُحسب من المتوفر الآن رجوعًا إلى الشهر. */
function calculateSummary(s: State, month: string, asOf: string, live: State) {
  const consumption = recordedConsumption(s,month);
  // خيل سُجّل بعد إقفال شهر فُتح للتعديل: ليس في التقرير المقفل، فلا يدخله صفًّا صفريًا.
  const later = new Set(s.horses.filter((h) => absentFrom(h, month)).map((h) => h.id));
  const rows = s.horses.map((h) => calculateHorseFinance(s,h,month,consumption,asOf)).filter((x) => !later.has(x.id) || !!x.previousOwners || Object.values(x).some((v) => typeof v === "number" && v !== 0));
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
    ...stockWindow(live,month),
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
    lossCount: rows.filter((h) => !h.privateHorse && h.margin < 0).length,
    incompleteCount: rows.filter((h) => h.active && !h.complete).length,
    expensePaymentCount: s.expensePayments.filter(
      (p) => p.status !== "void" && day(p.paidAt).slice(0, 7) === month,
    ).length,
    unpaidExpenseCount: unpaidExpenses(s, month),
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