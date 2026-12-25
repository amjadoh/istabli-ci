// T-132 ب، البنود 2 إلى 5: زر ظاهر يقبله الخادم، و«هذا الشهر وحده / من الآن»، وأرشفة الصنف، وغير المسدد من دالة واحدة.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { stableOwes } from "../functions/src/account-deletion";
import { daysIn, lastDayOf } from "../functions/src/dates";
import { applyCommand, emptyState, ownerBilledExpense, visibleState, type Actor, type State } from "../functions/src/domain";
import { currentAlerts } from "../functions/src/alerts";
import { ownerExpense } from "../functions/src/estimates";
import { expenseFeedMeal } from "../functions/src/feeding";
import { expensePlan } from "../functions/src/finance";
import { operationalFollowUp } from "../functions/src/follow-up";
import { listedItem } from "../functions/src/inventory";
import { inventoryNeeds } from "../functions/src/inventory-needs";
import { needs } from "../functions/src/operate-needs";
import { financialActions, inClosedMonth, openFromProblem } from "../functions/src/periods";
import { staffMonthsToLoad, unpaidExpenses } from "../functions/src/unpaid-expenses";

mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-10T12:00:00Z") });
const NOV = "2026-11", DEC = "2026-12", TODAY = "2026-12-10";
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" }, staff: Actor = { uid: "staff", role: "employee", displayName: "سالم" };
let seq = 0;
const run = (s: State, action: string, data: any, day: string, id?: string, a = admin) =>
  applyCommand(s, a, { action, ...(id ? { id } : {}), requestId: "pbr_" + String(++seq).padStart(5, "0"), data }, day + "T09:00:00Z");
const power = (cost: number, startMonth = NOV) => ({ name: "كهرباء", cost, frequency: "monthly", startMonth, expenseKind: "operating", expenseCategory: "other", chargedTo: "stable", allocationScope: "all_active", horseIds: [] });
const start = (startMonth = NOV) => run(applyCommand(emptyState(), admin, { action: "horse.save", requestId: "barq_horse", data: { name: "برق", status: "private", entryDate: startMonth + "-01", feeding: [] } },
  startMonth + "-01T06:00:00Z"), "expense.save", power(800, startMonth), startMonth + "-02");

test("سداد دُفع في شهر مقفل: الزر يختفي والخادم يرفض، ويرجع لما ينفتح الشهر", () => {
  let s = start(); const e = s.expenses[0].id;
  s = run(s, "expense.pay", { amount: 800, paidAt: "2026-11-11", period: NOV, expectedRemaining: 800 }, "2026-11-11", e);
  s = run(s, "finance.rollover", {}, "2026-12-01");
  const p = s.expensePayments[0], undo = (x: State) => run(x, "expense.payment.void", { reason: "خطأ" }, TODAY, p.id);
  assert.equal(inClosedMonth(s, p.paidAt), true); assert.throws(() => undo(s), /محفوظ ومقفل/);
  s = run(s, "finance.reopen", { month: NOV, reason: "تصحيح" }, "2026-12-05");
  assert.equal(inClosedMonth(s, p.paidAt), false); assert.equal(undo(s).expensePayments[0].status, "void");
});
test("خدمة مسجّلة: سبب الزر هو رفض الخادم، في شهر مقفل وفي شهر مفتوح للتعديل بعده شهر مقفل", () => {
  let s = applyCommand({ ...emptyState(), owners: [{ id: "fahd", displayName: "فهد" }] } as State, admin, { action: "horse.save", requestId: "najma_horse", data: { name: "نجمة", ownerId: "fahd", status: "boarding",
    entryDate: "2026-10-01", dueDate: "2026-10-01", boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "end", feeding: [] } }, "2026-10-01T06:00:00Z");
  s = run(s, "service.save", { kind: "horse", name: "حدادة", billing: "per_use", unit: "session", price: 100 }, "2026-10-02");
  s = run(s, "service.record", { serviceId: s.services[0].id, horseId: "najma_horse", date: "2026-10-15", quantity: 1, expectedUnitPrice: 100 }, "2026-10-15");
  const c = s.horses[0].serviceCharges[0], undo = (x: State) => run(x, "service.record.cancel", { chargeId: c.id, reason: "خطأ" }, TODAY, "najma_horse");
  assert.equal(openFromProblem(s, c.date), ""); assert.equal(run(s, "service.record.cancel", { chargeId: c.id, reason: "خطأ" }, "2026-10-20", "najma_horse").horses[0].serviceCharges[0].cancelled, true);
  const shut = run(run(s, "finance.rollover", {}, "2026-11-01"), "finance.rollover", {}, "2026-12-01"), open = run(shut, "finance.reopen", { month: "2026-10", reason: "تصحيح" }, "2026-12-05");
  assert.deepEqual([inClosedMonth(shut, c.date), inClosedMonth(open, c.date)], [true, false]);
  for (const x of [shut, open]) { const problem = openFromProblem(x, c.date); assert.ok(problem); assert.throws(() => undo(x), new RegExp(problem.slice(0, 20))); }
});
test("مصروف متكرر وشهر مفتوح للتعديل: نوفمبر وحده، أو من الآن", () => {
  let s = run(start(), "finance.rollover", {}, "2026-12-01"); const e = s.expenses[0].id, plans = (x: State) => [NOV, DEC].map((m) => expensePlan(x, x.expenses[0], m));
  s = run(run(s, "expense.save", power(1000), "2026-12-05", e), "finance.reopen", { month: NOV, reason: "فاتورة" }, "2026-12-06");
  assert.deepEqual(plans(s), [800, 1000]);
  const only = run(s, "expense.save", { monthScope: "month", month: NOV, cost: 850 }, "2026-12-07", e);
  assert.deepEqual(plans(only), [850, 1000]);
  assert.deepEqual(plans(run(only, "finance.reclose", { month: NOV }, "2026-12-08")), [850, 1000]);
  const later = run(s, "expense.save", { ...power(1200), monthScope: "now" }, "2026-12-07", e);
  assert.deepEqual(plans(later), [800, 1200]);
  assert.equal("monthScope" in later.expenses[0], false, "المدى لا يُحفظ في السجل");
  // «من الآن» بتكرار ثانٍ: أسبوعي 280 في ديسمبر = 280 × 31 ÷ 7 = 1,240، ونوفمبر المفتوح شهري 800 كما هو.
  assert.deepEqual(plans(run(s, "expense.save", { ...power(280), frequency: "weekly", monthScope: "now" }, "2026-12-07", e)), [800, 1240]);
  // سُدّد من نوفمبر 500: لا ينزل مبلغه عن المسدد، وفوقه يُقبل.
  const paid = run(s, "expense.pay", { amount: 500, paidAt: "2026-12-07", period: NOV, expectedRemaining: 800 }, "2026-12-07", e);
  assert.throws(() => run(paid, "expense.save", { monthScope: "month", month: NOV, cost: 400 }, "2026-12-07", e), /أقل مما دُفع/);
  assert.deepEqual(plans(run(paid, "expense.save", { monthScope: "month", month: NOV, cost: 600 }, "2026-12-07", e)), [600, 1000]);
  assert.throws(() => run(s, "expense.save", { monthScope: "month", month: DEC, cost: 850 }, "2026-12-07", e), /غير مفتوح للتعديل/);
  assert.throws(() => run(s, "expense.save", { monthScope: "month", month: NOV, cost: 850 }, "2026-12-07", e, staff), /لمالك الإسطبل أو نائبه/);
});
test("حذف صنف له حركات: يختفي من القوائم، ويُصحَّح شراؤه، وينضاف صنف بنفس الاسم", () => {
  let s = run(start(), "meal.save", { name: "شعير", unit: "كيس", minThreshold: 1 }, "2026-12-02"); const id = s.mealTypes[0].id;
  assert.equal(run(s, "meal.delete", {}, "2026-12-02", id).mealTypes.length, 0, "بلا حركات يُحذف");
  s = run(s, "stock.purchase", { amount: 10, total: 100, paidAt: "2026-12-03", method: "cash" }, "2026-12-03", id);
  const buy = s.inventoryTransactions.at(-1)!.id;
  s = run(run(s, "stock.move", { type: "remove", amount: 10, reason: "صرف" }, "2026-12-04", id), "meal.delete", {}, "2026-12-05", id);
  assert.deepEqual([s.mealTypes[0].archived, listedItem(s.mealTypes[0]), s.mealTypes[0].name], [true, false, "شعير"]);
  assert.equal(run(s, "stock.purchase.correct", { amount: 10, total: 120, reason: "فاتورة", expectedCorrectionId: buy }, "2026-12-06", buy).expenses.find((x) => x.stockTransactionId)!.cost, 120);
  const more = run(s, "stock.purchase.correct", { amount: 12, total: 120, reason: "فاتورة", expectedCorrectionId: buy }, "2026-12-06", buy);
  assert.equal(listedItem(more.mealTypes[0]), true, "صار له متوفر 2، فيرجع يظهر");
  const two = run(s, "meal.save", { name: "شعير", unit: "كيس", minThreshold: 1 }, "2026-12-07"), fresh = two.mealTypes.find((m) => !m.archived)!;
  assert.equal(two.mealTypes.length, 2);
  assert.equal(expenseFeedMeal({ id: "old_bill", name: "شعير" }, two.mealTypes)?.id, fresh.id, "الاسم للصنف المعروض لا المؤرشف");
  const bought = run(two, "stock.purchase", { amount: 5, total: 50, paidAt: "2026-12-08", method: "cash" }, "2026-12-08", fresh.id);
  assert.deepEqual([fresh.id, id].map((x) => bought.mealTypes.find((m) => m.id === x)!.currentStock), [5, 0]);
  // تنبيه «نفد» القديم، والاحتياج، وبرنامج التغذية: لا يظهر فيها المؤرشف.
  const alert = { id: "a1", kind: "stock_empty", mealTypeId: id, createdAt: "2026-12-04T09:00:00Z" };
  assert.equal(currentAlerts([alert], s.mealTypes).length, 0); assert.equal(currentAlerts([alert], [{ ...s.mealTypes[0], archived: false }]).length, 1);
  assert.deepEqual([inventoryNeeds(s, TODAY).items.length, inventoryNeeds(s, TODAY).needCount], [0, 0]);
  const feed = (x: State) => run(x, "horse.save", { ...x.horses[0], feeding: [{ mealTypeId: id, quantity: 1, frequency: "daily" }] }, "2026-12-08", x.horses[0].id);
  assert.throws(() => feed(s), /السجل غير موجود/);
  assert.equal("archived" in feed(more).mealTypes[0], false, "رجع للاستعمال: صنف عادي");
  assert.equal("archived" in run(s, "stock.purchase", { amount: 1, total: 10, paidAt: "2026-12-08", method: "cash" }, "2026-12-08", id).mealTypes[0], false);
});
test("غير المسدد: كل شهر من أول المصروف، في التوقع وحذف الحساب من قائمة واحدة", () => {
  // كهرباء 800 من سبتمبر بلا سداد، ولم يُحفظ إلا ما أقفله أول أمر في ديسمبر: 4 أشهر × 800 = 3,200.
  const s = start("2026-09"), total = (x: State) => unpaidExpenses(x, DEC).reduce((n, r) => n + r.remaining, 0);
  assert.equal(total(s), 3200); assert.equal(total(run(s, "finance.rollover", {}, "2026-12-01")), 3200);
  const f = operationalFollowUp(s, TODAY);
  assert.deepEqual([f.forecast.payables.total, f.forecast.payables.priorPeriods, f.forecast.payablesComplete], [3200, 2400, true]);
  assert.equal(f.observations.some((x) => x.code === "payable_history_incomplete"), false);
  assert.equal(stableOwes(s, TODAY), true);
  const gone = run(run(s, "finance.rollover", {}, "2026-12-01"), "expense.delete", {}, "2026-12-02", s.expenses[0].id);
  assert.equal(total(gone), 2400, "حُذف المتكرر: تبقى أشهره المحفوظة الثلاثة");
  // بداية الحسابات 1 نوفمبر: نوفمبر وديسمبر وحدهما = 1,600.
  const bounded: State = { ...s, settings: [{ id: "stable", accountingStartDate: "2026-11-01" }] };
  assert.deepEqual(unpaidExpenses(bounded, DEC).map((r) => [r.period, r.remaining]), [[NOV, 800], [DEC, 800]]);
});
test("غير المسدد عند الموظف: بمبلغ شهره كمالك الإسطبل، وقبل وصول لقطته لا يُعد بمبلغ اليوم (كهرباء نوفمبر 800 وصارت 1,000)", () => {
  const shut = run(start(), "finance.rollover", {}, "2026-12-01"), s = run(shut, "expense.save", power(1000), "2026-12-05", shut.expenses[0].id);
  const rows = (x: State) => unpaidExpenses(x, DEC).map((r) => [r.period, r.remaining]), mine = visibleState(s, staff), waiting: State = { ...mine, staffMonths: [] };
  assert.deepEqual(rows(s), [[NOV, 800], [DEC, 1000]], "مالك الإسطبل");
  assert.deepEqual([staffMonthsToLoad(waiting, DEC), rows(waiting)], [[NOV], [[DEC, 1000]]], "الموظف قبل وصول نوفمبر");
  assert.deepEqual([staffMonthsToLoad(mine, DEC), rows(mine)], [[], [[NOV, 800], [DEC, 1000]]], "وبعده");
  // كل مبلغ يراه يقبله الخادم. ونوفمبر يُطلب لأن 1,000 اليوم أكثر من 800 المسددة، ثم يظهر مسددًا.
  let paid = s;
  for (const r of unpaidExpenses(mine, DEC)) paid = run(paid, "expense.pay", { amount: r.remaining, paidAt: TODAY, period: r.period, expectedRemaining: r.remaining }, TODAY, r.expenseId, staff);
  assert.deepEqual([rows(paid), rows(visibleState(paid, staff)), staffMonthsToLoad({ ...visibleState(paid, staff), staffMonths: [] }, DEC)], [[], [], [NOV]]);
});
test("القواعد المكررة صارت واحدة: آخر الشهر، و«على المالك»، والأوامر المالية تقرأ كل مجموعات الحساب", () => {
  assert.deepEqual(["2026-12", "2028-02", "2026-02-10", "2100-02"].map((m) => [lastDayOf(m), daysIn(m)]), [["2026-12-31", 31], ["2028-02-29", 29], ["2026-02-28", 28], ["2100-02-28", 28]]);
  assert.equal(ownerBilledExpense, ownerExpense);
  assert.deepEqual([{ chargedTo: "owner" }, { allocations: { h: 100 } }, { chargedTo: "stable", allocations: { h: 100 } }, {}].map((e) => ownerExpense({ id: "e", ...e })), [true, true, false, false]);
  for (const action of financialActions) for (const group of ["horses", "mealTypes", "expenses", "income", "expensePayments", "financialPeriods", "inventoryTransactions", "settings"] as const)
    assert.ok(needs[action].includes(group), action + " · " + group);
});
