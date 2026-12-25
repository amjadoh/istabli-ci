import { groupDues, upcomingDues, type DatedDue } from "./upcoming-dues";
import { date, money, type Row, type State } from "./domain";
import { horseAccount, incurredExpense, ownerViews, type AccountItem } from "./accounts";
import { visitorBalanceAt } from "./services";
import { receiptCash, activeReceipt } from "./receipt-cash";
import { visitorCash } from "./receipt-cash";
import { businessDay } from "./dates";
import { isSupplierBill, supplierBill, expensePaid, financialSummary, monthEnd, NO_FEEDING_PLAN } from "./finance";
import { monthState, savedMonth } from "./month-state";
import { dueInMonth } from "./month-balance";
import { freeItem } from "./feed-valuation";
import { expenseShares, isFeedPurchase, monthlyExpense } from "./estimates";
import { feedingAtDate, horsePresentOn } from "./feeding";
import { unpricedUse } from "./unpriced-use";

export type FollowUpObservation = {
  code: string;
  entity: "horse" | "meal" | "expense" | "finance";
  period?: string;
  id: string;
  name: string;
  message: string;
  reasons?:string[];
};
export type CollectionFollowUp = {
  horseId: string;
  horseName: string;
  /** إسطبلي (D-021): صاحب المبلغ (المالك الحالي، أو مالك سابق بقي عليه شي بعد نقل الملكية). */
  ownerId: string;
  ownerName: string;
  amount: number;
  boarding: number;
  extras: number;
  oldestDueDate: string;
};
export type PayableFollowUp = {
  expenseId: string;
  name: string;
  period: string;
  planned: number;
  paid: number;
  remaining: number;
  historical: boolean;
};
const sum = (values: number[]) => money(values.reduce((total, value) => total + value, 0));
const privateHorse = (h: Row) => h.status === "private" || h.status === "archived" && h.previousStatus === "private";
const validAmount = (value: unknown) => (typeof value === "number" || typeof value === "string" && !!value.trim()) &&
  Number.isFinite(Number(value)) && Number(value) >= 0;
/** تسوية شراء، أو ما بقي من شراء بعد تسوية في شهر مقفل (D-134، الحكم 3)، قد يكون بالسالب وهو صحيح. */
const signedPurchase = (row: Row, value: unknown) => row.stockTransactionId && typeof value === "number" ? Math.abs(value) : value;
// إسطبلي (الجولة ٣٢، A-18): مصروف «المالك دفعها مباشرة» يُحفظ في سجل الخيل للمعلومية بلا مبلغ على أحد، فتكلفته صفر (أو فارغة في سجل
// لم تُكتب له تكلفة) مكتملة، لا «مبلغ المصروف غير مكتمل».
const validExpenseCost = (expense: Row, value: unknown = expense.cost) =>
  validAmount(value) || expense.paidBy === "owner_direct" && (value === undefined || value === null || value === "" || Number(value) === 0);
const validDay = (value: unknown) => {
  const day = businessDay(value);
  try { return date(day); } catch { return ""; }
};
const inRange = (value: unknown, start: string, end: string) => {
  const day = businessDay(value);
  return !!day && day >= start && day <= end;
};

export function missingHistory(state: State, month: string, savedMonths: Set<string>) {
  const missingHistoricalPeriods = new Set<string>();
  for (const expense of state.expenses.filter(e => e.frequency !== "once" && !isFeedPurchase(state, e))) {
    let period = String(expense.startMonth || businessDay(expense.createdAt).slice(0, 7));
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) continue;
    let limit = 0;
    while (period < month && limit++ < 1200) {
      if (!savedMonths.has(period)) missingHistoricalPeriods.add(period);
      const [year, number] = period.split("-").map(Number);
      period = new Date(Date.UTC(year, number, 1)).toISOString().slice(0, 7);
    }
  }
  return missingHistoricalPeriods;
}

/** Read-only operational view. This neither settles bills nor corrects saved data.
 * The forecast is this month's recorded cash movement if known balances settle,
 * never a bank balance, operating profit, or a promise of owner payment.
 */
/** إسطبلي (D-128، P-017 وP-020): «طلب إضافة الخدمة» و«طلب تغيير موعد الدفع» يراجعهما الموظف كذلك، فتُعدّ له كل الطلبات في «الطلبات» و«يحتاج
 *  إجراء اليوم». كانت لمالك الإسطبل ونائبه وحدهما (الجولة ٢٩، مراجعة م-2). من ليس من الإدارة ولا موظفًا لا يراجع شيئًا منهما. */
const TEAM_REVIEW_REQUESTS = new Set(["service_add", "timing_change"]);
export const requestsToReview = (requests: Row[], role: string | undefined, statuses = ["pending", "reviewing"]) =>
  requests.filter((r) => statuses.includes(r.status) && (role === "admin" || role === "employee" || !TEAM_REVIEW_REQUESTS.has(String(r.requestType || ""))));

/** اسم مهمة الطلبات في «مهام اليوم»: «مراجعة طلبات الإيواء» حين تكون كلها طلبات إيواء، وإلا «مراجعة الطلبات» (القاموس: الطلبات). */
export const requestsTaskKey = (requests: { requestType?: string }[]) =>
  requests.every((r) => ["boarding", "boarding_breeding", ""].includes(String(r.requestType || ""))) ? "reviewHorseRegistrationRequests" as const : "reviewRequests" as const;

export function operationalFollowUp(state: State, today: string, role = "admin") {
  date(today);
  const month = today.slice(0, 7), start = month + "-01", end = monthEnd(month);
  const observations: FollowUpObservation[] = [];
  const observe = (value: FollowUpObservation) => {
    if (!observations.some(item => item.code === value.code && item.entity === value.entity && item.id === value.id)) observations.push(value);
  };
  let cashComplete = true, payableAmountsComplete = true;
  const receipts = receiptCash(state).filter(receipt => {
    if (validAmount(receipt.cashAdjustment ? -Number(receipt.amount) : receipt.amount) && validDay(receipt.collectedAt)) {
      if (!receipt.horseId || !state.horses.some(horse => horse.id === receipt.horseId))
        observe({ code: "receipt_link_missing", entity: "finance", id: receipt.id, name: "دفعة مستلمة تحتاج ربطًا بكشف الحساب",
          message: "الدفعة المستلمة مسجلة، لكن الخيل المرتبط بها غير متاح؛ راجع السجل قبل تأكيد المتبقي على الملاك" });
      return true;
    }
    cashComplete = false;
    observe({ code: "receipt_cash_incomplete", entity: "finance", id: receipt.id, name: "دفعة مستلمة تحتاج مراجعة",
      message: "مبلغ الدفعات المستلمة أو تاريخه غير مكتمل؛ لا يدخل هذا السجل في التوقع حتى مراجعته" });
    return false;
  });
  const payments = state.expensePayments.filter(payment => !["void", "pending"].includes(payment.status)).filter(payment => {
    if (validAmount(signedPurchase(payment, payment.amount)) && validDay(payment.paidAt)) {
      if (!payment.expenseId || !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(payment.period || ""))) {
        payableAmountsComplete = false;
        observe({ code: "payment_period_missing", entity: "finance", id: payment.id, name: "سداد يحتاج ربطًا بالمصروف",
          message: "المبلغ المدفوع مسجل، لكن المصروف أو شهر السداد غير مكتمل؛ راجعه قبل تأكيد الالتزامات المتبقية" });
      }
      return true;
    }
    cashComplete = false; payableAmountsComplete = false;
    observe({ code: "payment_cash_incomplete", entity: "finance", id: payment.id, name: "سداد مصروف يحتاج مراجعة",
      message: "مبلغ السداد أو تاريخه غير مكتمل؛ لا يؤكد التوقع هذا السداد حتى مراجعته" });
    return false;
  });
  // An incomplete cash record cannot silently count as a zero payment, or settle
  // a horse's balance merely because an absent timestamp compares before today.
  const ledgerState: State = { ...state,
    income: state.income.filter(r => !activeReceipt(r) || validAmount(r.amount) && validDay(r.collectedAt)),
    expensePayments: payments };
  const collections = { dueToday: [] as CollectionFollowUp[], overdue: [] as CollectionFollowUp[], upcoming: [] as CollectionFollowUp[] };
  const future: DatedDue[] = [];
  const receivables = { total: 0, boarding: 0, extras: 0, priorMonthArrears: 0, overdueThisMonth: 0, dueToday: 0, upcoming: 0, incurred: 0 };
  let receivablesComplete = !observations.some(item => ["receipt_cash_incomplete", "receipt_link_missing"].includes(item.code));
  for (const horse of state.horses) {
    if (privateHorse(horse)) continue;
    if (horsePresentOn(horse, today) && (!businessDay(horse.accountAnchor || horse.dueDate) || !validAmount(horse.boardingFee))) {
      receivablesComplete = false;
      observe({ code: "boarding_terms_missing", entity: "horse", id: horse.id, name: horse.name,
        message: "تحتاج رسوم الإيواء أو بداية الاستحقاق إلى مراجعة قبل تأكيد المتوقع من المالك" });
    }
    // إسطبلي (D-021): كشف المالك الحالي وكشف كل مالك سابق بقي عليه شي، كلٌّ باسمه.
    for (const view of ownerViews(state, horse)) {
    const account = horseAccount(ledgerState, horse, today, end, view.key);
    const items = account.items.filter(item => item.remaining > 0 && Number.isFinite(item.remaining));
    if (account.items.some(item => !Number.isFinite(item.remaining))) receivablesComplete = false;
    const grouped = (selected: AccountItem[]): CollectionFollowUp => ({
      horseId: horse.id, horseName: horse.name || "خيل", ownerId: view.id, ownerName: view.name || horse.ownerName || "",
      amount: sum(selected.map(item => item.remaining)),
      boarding: sum(selected.filter(item => item.kind === "boarding").map(item => item.remaining)),
      extras: sum(selected.filter(item => item.kind !== "boarding").map(item => item.remaining)),
      oldestDueDate: selected.map(item => item.dueDate).sort()[0] || "",
    });
    for (const [name, selected] of [
      ["dueToday", items.filter(item => item.dueDate === today)],
      ["overdue", items.filter(item => item.dueDate < today)],
      ["upcoming", items.filter(item => item.dueDate > today)],
    ] as const) if (selected.length) collections[name].push(grouped(selected));
    // إسطبلي (العطلان 26 و51، D-025 وD-131): «حتى نهاية الشهر» بقاعدة بطاقة مالك الخيل: ما موعده في الشهر، ومصروف على المالك وقع فعلًا (G-06، سطره
    // «مستحق {الشهر}»). خدمة موعدها أول الشهر التالي خارجه؛ كانت تُجمع في التوقع ولا تُجمع في الرئيسية. وكل مبلغ له سطر واحد، فالأسطر تجمع المجموع.
    const inMonth = items.filter(item => dueInMonth(item, end, today));
    const incurred = inMonth.filter(item => incurredExpense(item, today)), later = inMonth.filter(item => item.dueDate > today && !incurred.includes(item));
    receivables.boarding += sum(inMonth.filter(item => item.kind === "boarding").map(item => item.remaining));
    receivables.extras += sum(inMonth.filter(item => item.kind !== "boarding").map(item => item.remaining));
    receivables.priorMonthArrears += sum(items.filter(item => item.dueDate < start).map(item => item.remaining));
    receivables.overdueThisMonth += sum(items.filter(item => item.dueDate >= start && item.dueDate < today).map(item => item.remaining));
    receivables.dueToday += sum(items.filter(item => item.dueDate === today).map(item => item.remaining));
    future.push(...upcomingDues(later, today));
    receivables.upcoming += sum(later.map(item => item.remaining));
    receivables.incurred += sum(incurred.map(item => item.remaining));
    }
  }
  for (const key of Object.keys(receivables) as (keyof typeof receivables)[]) receivables[key] = money(receivables[key]);
  receivables.total = money(receivables.boarding + receivables.extras);
  // المستحق على الزوار الآن (رسوم مسجلة لم تُسدَّد)؛ حجز مؤكد لم يحن موعده ليس مستحقًا (D-127).
  const visitorsDue = sum((state.visitorAccounts || []).map(account => visitorBalanceAt(account, today).balance));
  for (const rows of Object.values(collections)) rows.sort((a, b) => a.oldestDueDate.localeCompare(b.oldestDueDate) || a.horseId.localeCompare(b.horseId));

  // إسطبلي (العطل 83): الخيل الخارج لا يُعدَّل برنامجه (يوم خروجه ولا بعده)، فلا يُطلب.
  for (const horse of state.horses.filter(h => h.status !== "archived" && horsePresentOn(h, today))) {
    const feeding = feedingAtDate(horse, today);
    if (!feeding.some(f=>state.mealTypes.find(m=>m.id===f.mealTypeId)?.itemKind!=="supply")) observe({ code: "feeding_missing", entity: "horse", id: horse.id, name: horse.name,
      message: "سجّل برنامج التغذية لحساب تكلفة الخيل" });
    for (const plan of feeding) {
      if (!Number.isFinite(Number(plan.quantity)) || Number(plan.quantity) <= 0)
        observe({ code: "feeding_quantity_missing", entity: "horse", id: horse.id, name: horse.name,
          message: "راجع كمية كل صنف في برنامج التغذية" });
      const meal = state.mealTypes.find(m => m.id === plan.mealTypeId);
      if (!meal) observe({ code: "feeding_item_missing", entity: "horse", id: horse.id, name: horse.name,
        message: "اختر صنفًا متاحًا في المخزون لبرنامج التغذية" });
      if (plan.frequency === "monthly" && !plan.schedule?.length)
        observe({ code: "feeding_schedule_missing", entity: "horse", id: horse.id, name: horse.name,
          message: "حدّد مواعيد التغذية لحساب استهلاك المخزون" });
    }
  }
  for (const meal of state.mealTypes) {
    if (!freeItem(meal) && (!(Number(meal.pricePerUnit) > 0) || !Number.isFinite(Number(meal.pricePerUnit))))
      observe({ code: "feed_price_missing", entity: "meal", id: meal.id, name: meal.name,
        message: "أدخل سعر الصنف لحساب تكلفة التغذية والشراء" });
    if (!String(meal.unit || "").trim() || meal.feedingUnit &&
        (!(Number(meal.feedingUnitsPerPurchaseUnit) > 0) || !Number.isFinite(Number(meal.feedingUnitsPerPurchaseUnit))))
      observe({ code: "feed_unit_missing", entity: "meal", id: meal.id, name: meal.name,
        message: "راجع وحدة الصنف وعدد وحدات التغذية فيه" });
  }
  // إسطبلي (العطل 68، D-131): ما صُرف بلا سعر يُخفي صافي الشهر، فيُذكر باسم صنفه (ولو حُذف) لمن يحدد سعره (P-055).
  if (role === "admin") for (const item of unpricedUse(state, month))
    observe({ code: "stock_use_unpriced", entity: "meal", id: item.id, name: item.name, message: "صُرف من هذا الصنف بلا سعر؛ حدد سعره ليُحسب صافي الشهر" });
  const current = monthState(state, month);
  for (const expense of current.expenses.filter(e => !isFeedPurchase(current, e))) {
    if (!validExpenseCost(expense)) {
      observe({ code: "expense_cost_missing", entity: "expense", id: expense.id, name: expense.name || "مصروف",
        message: "مبلغ المصروف غير مكتمل أو يحتاج مراجعة؛ لا يمكن تأكيد الالتزام المالي" });
      continue;
    }
    const planned = monthlyExpense(expense, month);
    if (planned > 0 && sum(Object.values(expenseShares(current, expense, month))) < planned)
      observe({ code: "expense_unallocated", entity: "expense", id: expense.id, name: expense.name,
        message: "جزء من تكلفة المصروف غير موزع على الخيل؛ راجع نطاق التوزيع" });
    if (expense.frequency === "once" && expense.horseIds?.length && !expense.allocations)
      observe({ code: "expense_allocation_approval", entity: "expense", id: expense.id, name: expense.name,
        message: "مصروف مرتبط بخيل يحتاج اعتماد توزيعه قبل الدفعات المستلمة" });
  }
  const financial = financialSummary(ledgerState, month, today);
  const left = new Set(state.horses.filter(h => h.status === "archived").map(h => h.id));
  for (const horse of financial.horses.filter(h => h.active && !h.complete)) {
    const missing = horse.missing.filter(reason => !(reason === NO_FEEDING_PLAN && left.has(horse.id)));
    if (missing.length && !observations.some(item => item.entity === "horse" && item.id === horse.id))
      observe({ code: "horse_cost_incomplete", entity: "horse", id: horse.id, name: horse.name,
        reasons: missing,
        message: missing.map(reason => {
          const [kind, name] = reason.split(": ");
          if (kind === "خصم التغذية غير مفعل") return name + " لا يُصرف من المخزون تلقائيًا بعد — فعّل الصرف التلقائي";
          if (kind === "التغذية المسجلة لا تغطي كامل الفترة") return "أكمل سجل التغذية للصنف " + name;
          return "راجع " + reason;
        }).join("، ") });
  }

  // Later receipts/payments must not suppress today's outstanding or inflate cash.
  const paymentsThroughToday = payments.filter(payment => {
    const paidDay = businessDay(payment.paidAt);
    return payment.status !== "void" && !!paidDay && paidDay <= today;
  });
  const asOfState: State = { ...ledgerState, expensePayments: paymentsThroughToday };
  const actual = {
    collected: money(sum(receipts.filter(receipt => inRange(receipt.collectedAt, start, today)).map(receipt => Number(receipt.amount)))+visitorCash(state,month,today)),
    paid: sum(paymentsThroughToday.filter(payment => inRange(payment.paidAt, start, today)).map(payment => Number(payment.amount || 0))),
    net: 0,
  };
  actual.net = money(actual.collected - actual.paid);
  const savedPeriods = new Set(state.financialPeriods.filter(period => savedMonth(period) && period.basis && period.id < month).map(period => String(period.id)));
  const knownPeriods = new Set([month, ...savedPeriods]);
  // Dated once-only bills remain known liabilities even before the first saved period.
  for (const expense of state.expenses) {
    const incurred = businessDay(expense.incurredAt || expense.createdAt);
    if (expense.frequency === "once" && incurred && incurred.slice(0, 7) < month) knownPeriods.add(incurred.slice(0, 7));
  }
  const payableRows: PayableFollowUp[] = [];
  for (const period of [...knownPeriods].sort()) {
    const definitions = monthState(asOfState, period);
    const hasBasis = period === month || savedPeriods.has(period);
    for (const expense of definitions.expenses) {
      if (!hasBasis && expense.frequency !== "once") continue;
      // A recurring feed budget is not an additional supplier invoice. Recorded
      // purchase invoices and their payments remain included exactly once.
      if (isFeedPurchase(definitions, expense) && expense.frequency !== "once") continue;
      if (!validExpenseCost(expense, signedPurchase(expense, expense.cost)) || expense.frequency === "once" && !validDay(expense.incurredAt || expense.createdAt)) {
        payableAmountsComplete = false;
        observe({ code: "expense_cost_missing", entity: "expense", period, id: expense.id, name: expense.name || "مصروف",
          message: "مبلغ المصروف أو تاريخ استحقاقه غير مكتمل؛ توقع المدفوعات يحتاج مراجعة هذا السجل" });
        continue;
      }
      if (expense.payLater && !isSupplierBill(expense)) continue;
      const bill = expense.payLater ? supplierBill(asOfState, expense) : undefined;
      if (bill && bill.period !== period) continue;
      const planned = bill ? bill.total : monthlyExpense(expense, period), paid = bill ? bill.paid : expensePaid(asOfState, expense.id, period);
      const remaining = money(Math.max(0, planned - paid));
      if (remaining > 0) payableRows.push({ expenseId: expense.id, name: expense.name || "مصروف", period,
        planned, paid, remaining, historical: period < month });
    }
  }
  const missingHistoricalPeriods = missingHistory(state, month, savedPeriods);
  if (state.historyReview?.month === month ? state.historyReview.needed : missingHistoricalPeriods.size) observe({ code: "payable_history_incomplete", entity: "finance", id: month, name: "الفترات السابقة",
    message: "راجع الفترات السابقة وأكمل حساباتها المحفوظة قبل اعتماد توقع المدفوعات" });
  const payables = {
    total: sum(payableRows.map(row => row.remaining)),
    currentMonth: sum(payableRows.filter(row => !row.historical).map(row => row.remaining)),
    priorPeriods: sum(payableRows.filter(row => row.historical).map(row => row.remaining)),
    rows: payableRows,
  };
  const excludedFeedBudget = sum(current.expenses.filter(e => e.frequency !== "once" && isFeedPurchase(current, e) && validAmount(e.cost)).map(e => monthlyExpense(e, month)));
  return {
    today, collections,
    collectionTotals: { dueToday: sum(collections.dueToday.map(row => row.amount)), overdue: sum(collections.overdue.map(row => row.amount)), upcoming: sum(collections.upcoming.map(row => row.amount)) },
    pendingRequests: requestsToReview(state.registrationRequests, role, ["pending", "reviewing", "awaiting_owner_approval"])
      .map(request => ({ id: request.id, requestType: String(request.requestType || ""), horseName: request.horseName || "خيل", ownerName: request.ownerName || "", status: request.status })),
    observations,
    forecast: {
      month, through: today, end, actual, receivables, visitorsDue, upcomingDates: groupDues(future), payables,
      projectedMovement: money(actual.net + receivables.total + visitorsDue - payables.total),
      excludedFeedBudget,
      inventoryNeedsExcluded: true as const,
      historicalPayablesScope: "saved-periods-and-dated-bills" as const,
      missingHistoricalPeriods: [...missingHistoricalPeriods].sort(),
      cashComplete,
      receivablesComplete,
      costEstimatesComplete: financial.incompleteCount === 0 && !observations.some(item =>
        ["feed_price_missing", "feed_unit_missing", "feeding_quantity_missing", "feeding_item_missing", "expense_cost_missing"].includes(item.code)),
      payablesComplete: payableAmountsComplete && missingHistoricalPeriods.size === 0,
      complete: cashComplete && receivablesComplete && payableAmountsComplete && missingHistoricalPeriods.size === 0,
    },
  };
}

export type OperationalFollowUp = ReturnType<typeof operationalFollowUp>;
