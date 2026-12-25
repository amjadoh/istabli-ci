// إسطبلي (D-134، الأحكام 1 و2 و3): فتح شهر مقفل ثم إقفاله بلا أي تعديل لا يغيّر أي رقم، لا فيه ولا في غيره. وما سُوّي بعد الإقفال يبقى في شهر تسويته.
// والمتراكم (المتبقي، وقيمة المخزون، وعدد غير المسدد) يُحسب كاملًا في الشهر المفتوح، فلا يتغير إلا بما صُحّح في شهر قبله.
// كان: الإيرادات 4,000 تصير 5,000 والصافي 3,925 يصير 4,900 بمجرد فتح نوفمبر.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { accountRevision, horseAccount } from "../functions/src/accounts";
import { expensePlan, financialSummary, monthMovement } from "../functions/src/finance";
import { operationalFollowUp } from "../functions/src/follow-up";
import { monthState } from "../functions/src/month-state";
import { stockQuantityAt } from "../functions/src/stock-values";
import { monthPurchases } from "../functions/src/purchase-correction";
import { horseMonthBalance } from "../src/owner-statement";

mock.timers.enable({ apis: ["Date"], now: new Date("2027-01-20T12:00:00Z") });
const NOV = "2026-11", DEC = "2026-12", H = "barq_horse";
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" }, staff: Actor = { uid: "staff", role: "employee", displayName: "سالم" };
let seq = 0;
const run = (s: State, action: string, data: any, day: string, id?: string, a = admin) => applyCommand(s, a, { action, ...(id ? { id } : {}), requestId: "orr_" + String(++seq).padStart(5, "0"), data }, day + "T09:00:00Z");
const terms = { status: "boarding", boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "start", feeding: [] };
const stable = (from = "2026-11-01") => applyCommand({ ...emptyState(), owners: [{ id: "fahd", displayName: "فهد" }, { id: "saad", displayName: "سعد" }] } as State, admin,
  { action: "horse.save", requestId: H, data: { ...terms, name: "برق", ownerId: "fahd", entryDate: from, dueDate: from } }, from + "T06:00:00Z");
const horse = (s: State) => s.horses.find((h) => h.id === H)!;
const late = (s: State, day: string) => run(s, "horse.save", { ...terms, name: "نجمة", ownerId: "saad", entryDate: "2026-11-01", dueDate: "2026-11-01", paymentTiming: "end" }, day);
const pay = (s: State, amount: number, day: string, paidAt = day) => run(s, "income.pay", { paymentType: "partial", periods: [], amount, paidAt, method: "cash", expectedRevision: accountRevision(s, horse(s)) }, day, H);
const reopen = (s: State, day: string, month = NOV) => run(s, "finance.reopen", { month, reason: "تصحيح" }, day);
const reclose = (s: State, day: string, month = NOV) => run(s, "finance.reclose", { month }, day);
const rollover = (s: State, day: string) => run(s, "finance.rollover", {}, day);
const F = (s: State, month: string): any => financialSummary(s, month, "2026-12-10");
/** كل رقم في ملخص الشهر بمساره (الأصفار والنصوص خارجها). */
function numbers(x: any, path = "", out: Record<string, number> = {}): Record<string, number> {
  if (typeof x === "number") { if (x) out[path] = x; }
  else if (Array.isArray(x)) x.forEach((v, i) => numbers(v, path + "/" + (v?.id || v?.key || v?.ownerId || i), out));
  else if (x && typeof x === "object") for (const k of Object.keys(x)) numbers(x[k], path + "/" + k, out);
  return out;
}
const all = (s: State) => ["2026-10", NOV, DEC, "2027-01"].map((m) => numbers({ ...F(s, m), movement: monthMovement(s, m, F(s, m)), cards: s.horses.map((h) => ({ id: h.id, left: horseMonthBalance(s, h, m, "2027-01-20").total })) }));
/** فتح الشهر، ثم إقفاله، ثم فتحه مرة ثانية: كل رقم في كل شهر كما هو. */
function unchanged(s: State, day: string, month = NOV) {
  const before = all(s), open = reopen(s, day, month), again = reclose(open, day, month);
  assert.deepEqual(all(open), before, "بعد الفتح");
  assert.deepEqual(all(again), before, "بعد إعادة الإقفال");
  assert.deepEqual(all(reopen(again, day, month)), before, "بعد فتحه مرة ثانية");
  return open;
}
/** شراء 20 بـ`total` وصرف 5 منه في نوفمبر. */
function stock(total: number, s = stable()) {
  s = run(s, "meal.save", { name: "شعير", unit: "كيس", minThreshold: 1 }, "2026-11-02");
  const id = s.mealTypes[0].id;
  s = run(s, "stock.purchase", { amount: 20, total, paidAt: "2026-11-03", method: "cash" }, "2026-11-03", id);
  const bill = s.inventoryTransactions.at(-1)!.id;
  s = run(s, "stock.move", { type: "remove", amount: 5, reason: "صرف" }, "2026-11-10", id);
  const fix = (x: State, value: number, day: string) => run(x, "stock.purchase.correct", { amount: 20, total: value, reason: "فاتورة", expectedCorrectionId: x.inventoryTransactions.find((t) => t.id === bill)!.latestCorrectionId || bill }, day, bill);
  return { s, fix };
}

test("الحكم 1: دفعة أُلغيت، وشراء صُحّح، وخيل سُجّل متأخرًا بعد إقفال نوفمبر: الأرقام كما هي بعد فتحه وإقفاله (الإيرادات 4,000 لا 5,000)", () => {
  const { s: november, fix } = stock(200);
  let s = rollover(pay(november, 1000, "2026-11-20"), "2026-12-01");
  s = fix(late(s, "2026-12-02"), 300, "2026-12-03");
  s = run(s, "income.void", { reason: "خطأ", expectedRevision: accountRevision(s, horse(s)) }, "2026-12-04", s.income[0].id);
  const of = (x: State) => [NOV, DEC].map((m) => { const f = F(x, m), v = monthMovement(x, m, f); return [v.revenue, f.invoicePurchases, f.consumption.manual, v.net, f.collected, f.paid]; });
  // برق 1,000 كل شهر، ونجمة 1,000 عن ديسمبر و1,000 عن نوفمبر «أشهر سابقة». الشراء 200 + 100، والصرف 5 من 20: 50 + 25.
  const expected = [[1000, 200, 50, 950, 1000, 200], [3000, 100, 25, 2975, -1000, 100]];
  assert.deepEqual(of(s), expected);
  assert.deepEqual(of(unchanged(s, "2026-12-05")), expected);
});
test("الحكم 1: تصحيح دفعة 1,000 إلى 700 بعد الإقفال: نوفمبر 1,000 وديسمبر −300، والمجموع 700 قبل الفتح وبعده", () => {
  let s = rollover(pay(stable(), 1000, "2026-11-20"), "2026-12-01");
  s = run(s, "income.correct", { reason: "خطأ", paymentType: "partial", periods: [], amount: 700, paidAt: "2026-11-20", method: "bank", expectedRevision: accountRevision(s, horse(s)) }, "2026-12-05", s.income[0].id);
  const collected = (x: State) => [NOV, DEC].map((m) => F(x, m).collected);
  assert.deepEqual([collected(s), collected(unchanged(s, "2026-12-06"))], [[1000, -300], [1000, -300]]);
});
test("الحكم 3: 100 ← 90 (نوفمبر مقفل) ← 210 (نوفمبر مفتوح): نوفمبر 210 وديسمبر 0، والتسوية الملغاة باقية بأثرها", () => {
  const { s: november, fix } = stock(100);
  const first = fix(rollover(november, "2026-12-01"), 90, "2026-12-03");
  const of = (x: State, months = [NOV, DEC]) => months.map((m) => [F(x, m).invoicePurchases, F(x, m).paid, F(x, m).consumption.manual]);
  assert.deepEqual(of(first), [[100, 100, 25], [-10, -10, -2.5]]);
  const s = fix(reopen(first, "2026-12-05"), 210, "2026-12-06");
  // صرف 5 من 20 بـ210 = 52.50 كلها في نوفمبر.
  assert.deepEqual(of(s), [[210, 210, 52.5], [0, 0, 0]]);
  const settled = s.expenses.find((e) => e.purchaseAdjustment)!, payment = s.expensePayments.find((p) => p.expenseId === settled.id)!;
  assert.deepEqual([settled.cost, settled.settlementCancelled.cost, payment.status, payment.amount], [0, -10, "void", -10]);
  assert.deepEqual(s.inventoryTransactions.filter((t) => t.movementKind === "purchase_correction").map((t) => [t.settlementPeriod, t.settlementCancelled?.period]), [[NOV, DEC], [NOV, undefined]]);
  unchanged(reclose(s, "2026-12-07"), "2026-12-08");
});
test("الحكم 3: ولو أُقفل ديسمبر: تسويته باقية −10، ونوفمبر 220، والمجموع 210", () => {
  const { s: november, fix } = stock(100);
  let s = rollover(fix(rollover(november, "2026-12-01"), 90, "2026-12-03"), "2027-01-02");
  s = fix(reopen(s, "2027-01-05"), 210, "2027-01-06");
  assert.deepEqual([NOV, DEC, "2027-01"].map((m) => [F(s, m).invoicePurchases, F(s, m).paid, F(s, m).consumption.manual]), [[220, 220, 55], [-10, -10, -2.5], [0, 0, 0]]);
  // القائمة تحت العنوان: فاتورة نوفمبر بـ220 المحتسبة فيه وإجماليها 210، وتسوية ديسمبر −10. كانت 210 تحت عنوان 220.
  assert.deepEqual([NOV, DEC].map((m) => { const x = monthPurchases(s, m); return [x.bills.map((b) => [b.amount, b.total, b.quantity]), x.settlements.map((t) => t.cashDelta)]; }), [[[[220, 210, 20]], []], [[], [-10]]]);
  unchanged(reclose(s, "2027-01-07"), "2027-01-08");
});
test("الحكم 3: تسوية مقفلة أكبر من الفاتورة: 100 ← 300 (ديسمبر +200 مقفل) ← 150 في نوفمبر المفتوح: نوفمبر −50 وديسمبر +200، وتوقع النقد مكتمل", () => {
  const { s: november, fix } = stock(100);
  let s = rollover(fix(rollover(november, "2026-12-01"), 300, "2026-12-03"), "2027-01-02");
  s = fix(reopen(s, "2027-01-05"), 150, "2027-01-06");
  assert.deepEqual([NOV, DEC].map((m) => [F(s, m).invoicePurchases, F(s, m).purchases, F(s, m).paid]), [[-50, -50, -50], [200, 200, 200]]);
  const { cashComplete, payablesComplete } = operationalFollowUp(s, "2027-01-06").forecast;
  assert.deepEqual([cashComplete, payablesComplete], [true, true]);
  unchanged(reclose(s, "2027-01-07"), "2027-01-08");
});
test("الحكم 1: مصروف متكرر رُفع أو حُذف بعد الإقفال، وخيل سُجّل بعده: حصص نوفمبر كما أُقفل، وما عُدّل وهو مفتوح يدخله", () => {
  const monthly = (s: State, name: string, cost: number, day: string, id?: string, a = admin) => run(s, "expense.save", { name, cost, frequency: "monthly", startMonth: NOV, expenseKind: "operating", expenseCategory: "other", chargedTo: "stable",
    allocationScope: "all_active", horseIds: [] }, day, id, a);
  let s = monthly(monthly(stable(), "كهرباء", 800, "2026-11-02"), "حارس", 300, "2026-11-02");
  const [power, guard] = s.expenses.map((e) => e.id);
  s = run(monthly(late(s, "2026-12-02"), "كهرباء", 1000, "2026-12-05", power), "expense.delete", {}, "2026-12-06", guard);
  const shares = (x: State, m: string) => [F(x, m).other, ...F(x, m).horses.map((h: any) => h.other)];
  assert.deepEqual([shares(s, NOV), shares(s, DEC)], [[1100, 1100], [1000, 500, 500]]);
  s = unchanged(s, "2026-12-07");
  assert.deepEqual([shares(s, NOV), shares(s, DEC)], [[1100, 1100], [1000, 500, 500]], "وخيل لم يكن في التقرير لا يدخله صفًّا صفريًا");
  assert.deepEqual([expensePlan(s, { id: power }, NOV), expensePlan(s, { id: guard }, NOV), expensePlan(s, { id: power }, DEC)], [800, 300, 1000]);
  // مصروف من الموظف: الشهر مقفل عليه، فلا يدخله. ورفع الكهرباء والشهر مفتوح يدخله.
  s = monthly(s, "سباك", 50, "2026-12-08", undefined, staff);
  assert.equal(F(s, NOV).other, 1100);
  s = monthly(s, "كهرباء", 1200, "2026-12-08", power);
  assert.deepEqual([shares(s, NOV), F(reclose(s, "2026-12-09"), NOV).other], [[1500, 1500], 1500]);
});
test("صنف حُذف في ديسمبر ونوفمبر مفتوح للتعديل: يبقى في ملف نوفمبر بكميته وقيمته", () => {
  let { s } = stock(100);
  const id = s.mealTypes[0].id;
  s = reopen(rollover(s, "2026-12-01"), "2026-12-05");
  s = run(run(s, "stock.move", { type: "remove", amount: 15, reason: "صرف" }, "2026-12-06", id), "meal.delete", {}, "2026-12-07", id);
  const nov = (x: State) => [monthState(x, NOV).mealTypes.map((m) => m.name), stockQuantityAt(x, id, NOV), F(x, NOV).stockValue];
  assert.deepEqual([nov(s), nov(reclose(s, "2026-12-08"))], [[["شعير"], 15, 75], [["شعير"], 15, 75]]);
});
test("المتراكم: صنف جديد بلا سعر في يناير لا يُخفي قيمة مخزون نوفمبر متى فُتح (75، وكانت تصير مجهولة)", () => {
  let { s } = stock(100);
  s = rollover(rollover(s, "2026-12-01"), "2027-01-02");
  s = run(s, "meal.save", { name: "برسيم", unit: "ربطة", minThreshold: 1 }, "2027-01-05");
  s = run(s, "stock.move", { type: "add", amount: 3, reason: "وُجد في المخزن" }, "2027-01-06", s.mealTypes[1].id);
  const nov = (x: State) => [F(x, NOV).openingStockValue, F(x, NOV).stockValue];
  assert.deepEqual(nov(s), [0, 75]);
  assert.deepEqual(nov(unchanged(s, "2027-01-07")), [0, 75]);
  assert.equal(F(s, "2027-01").stockValue, null, "ويناير نفسه مجهول: ثلاث ربطات بلا سعر");
});
test("المتراكم: دفعة سُجّلت في أكتوبر بعد فتحه: نوفمبر المقفل كما حُفظ (2,000)، ومتى فُتح انتقلت إليه (1,400)، ويطابق الكشف", () => {
  let s = rollover(stable("2026-10-01"), "2026-12-01");
  s = reclose(pay(reopen(s, "2026-12-05", "2026-10"), 600, "2026-12-05", "2026-10-20"), "2026-12-05", "2026-10");
  const left = (x: State) => [F(x, NOV).outstanding, horseMonthBalance(x, horse(x), NOV, "2026-12-10").total];
  assert.deepEqual([F(s, "2026-10").outstanding, ...left(s)], [400, 2000, 2000]);
  s = reopen(s, "2026-12-06");
  assert.deepEqual(left(s), [1400, 1400]);
  assert.deepEqual([F(s, NOV).expected, F(s, NOV).collected], [1000, 0], "وإيراد نوفمبر ودفعاته كما هي");
  s = pay(s, 150, "2026-12-07", "2026-11-25");
  assert.deepEqual([left(s), left(reclose(s, "2026-12-08"))], [[1250, 1250], [1250, 1250]]);
  assert.equal(horseAccount(s, horse(s), "2026-12-10").outstanding, 2250, "الكشف: 3,000 − 600 − 150");
});
// أمثلة مراجعة أسترا (24 ديسمبر): فرق ثابت كان يُحفظ عند الفتح ويبقى بعد أن يُسدَّد بنده أو يُلغى، فيصير المتبقي −1,000.
test("المتراكم: أُلغيت دفعة أكتوبر بعد فتحه، ثم سُدّد 2,000 في نوفمبر: المتبقي 0 لا −1,000، ولا شهر متأخر", () => {
  let s = rollover(rollover(pay(stable("2026-10-01"), 1000, "2026-10-05"), "2026-11-02"), "2026-12-01");
  s = reopen(s, "2026-12-05", "2026-10");
  s = reclose(run(s, "income.void", { reason: "خطأ", expectedRevision: accountRevision(s, horse(s)) }, "2026-12-05", s.income[0].id), "2026-12-05", "2026-10");
  assert.equal(F(s, NOV).outstanding, 1000, "المقفل كما حُفظ");
  s = pay(reopen(s, "2026-12-06"), 2000, "2026-12-07", "2026-11-25");
  const of = (x: State) => { const row = F(x, NOV).horses[0], b = horseMonthBalance(x, horse(x), NOV, "2026-12-10"); return [row.outstanding, row.overdueCycles, row.advanceCredit, b.total, b.late, b.due]; };
  assert.deepEqual([of(s), of(reclose(s, "2026-12-08"))], [[0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0]]);
});
test("المتراكم: كهرباء نوفمبر سُدّدت من أكتوبر المفتوح ثم أُلغي السداد: غير المسدد واحدة لا اثنتان", () => {
  let s = run(stable("2026-10-01"), "expense.save", { name: "كهرباء", cost: 800, frequency: "monthly", startMonth: NOV, expenseKind: "operating", expenseCategory: "other", chargedTo: "stable", allocationScope: "all_active", horseIds: [] }, "2026-11-02");
  s = reopen(rollover(s, "2026-12-01"), "2026-12-05", "2026-10");
  s = run(s, "expense.pay", { period: NOV, expectedRemaining: 800, amount: 800, paidAt: "2026-10-30" }, "2026-12-05", s.expenses[0].id);
  assert.equal(F(s, NOV).unpaidExpenseCount, 1, "المقفل كما حُفظ");
  s = reopen(s, "2026-12-06");
  assert.equal(F(s, NOV).unpaidExpenseCount, 0);
  s = run(s, "expense.payment.void", { reason: "خطأ" }, "2026-12-07", s.expensePayments[0].id);
  assert.deepEqual([F(s, NOV).unpaidExpenseCount, F(reclose(s, "2026-12-08"), NOV).unpaidExpenseCount], [1, 1]);
});
test("المتراكم: شراء أكتوبر صُحّح إلى 200 ثم أُعيد إلى 100 ونوفمبر مفتوح: قيمة مخزونه 75 كما هي، لا صفر", () => {
  let s = run(stable("2026-10-01"), "meal.save", { name: "شعير", unit: "كيس", minThreshold: 1 }, "2026-10-02");
  const id = s.mealTypes[0].id, fix = (x: State, amount: number, total: number, day: string) => { const bill = x.inventoryTransactions.find((t) => t.movementKind === "purchase")!; return run(x, "stock.purchase.correct", { amount, total, reason: "فاتورة", expectedCorrectionId: bill.latestCorrectionId || bill.id }, day, bill.id); };
  s = run(s, "stock.purchase", { amount: 20, total: 100, paidAt: "2026-10-03", method: "cash" }, "2026-10-03", id);
  s = run(s, "stock.move", { type: "remove", amount: 5, reason: "صرف" }, "2026-10-10", id);
  s = rollover(rollover(s, "2026-11-02"), "2026-12-01");
  const stock = (x: State) => [F(x, "2026-10").stockValue, F(x, NOV).openingStockValue, F(x, NOV).stockValue];
  assert.deepEqual(stock(s), [75, 75, 75]);
  s = reclose(fix(reopen(s, "2026-12-05", "2026-10"), 40, 200, "2026-12-05"), "2026-12-05", "2026-10");
  assert.deepEqual(stock(s), [175, 75, 75], "نوفمبر المقفل كما حُفظ");
  s = reopen(s, "2026-12-06");
  assert.deepEqual(stock(s), [175, 175, 175]);
  s = reclose(fix(reopen(s, "2026-12-07", "2026-10"), 20, 100, "2026-12-07"), "2026-12-07", "2026-10");
  assert.deepEqual([stock(s), stock(reclose(s, "2026-12-08"))], [[75, 75, 75], [75, 75, 75]]);
});
test("الحكم 1: حفظ الخيل المتأخر ونوفمبر مفتوح بلا تغيير في رسومه يبقي سطر «أشهر سابقة» في ديسمبر، وتغييرها يزيله", () => {
  let s = reopen(late(stable(), "2026-12-02"), "2026-12-05");
  const star = () => s.horses.find((h) => h.name.startsWith("نجمة"))!, save = (data: any) => run(s, "horse.save", { ...star(), ownerId: "saad", ...data }, "2026-12-06", star().id);
  const of = (x: State) => [NOV, DEC].map((m) => { const h = F(x, m).horses.find((y: any) => y.id === star().id); return [h?.expected || 0, h?.priorBoarding || 0]; });
  s = save({ name: "نجمة الشمال" });
  assert.deepEqual(of(s), [[0, 0], [1000, 1000]]);
  s = save({ dueDate: "2026-12-01" });
  assert.deepEqual(of(s), [[0, 0], [1000, 0]], "بداية الاحتساب صارت ديسمبر");
});
test("الحكم 1: خروج بتاريخ في نوفمبر المفتوح وديسمبر مقفل يُرفض كالاستعادة، فلا يسقط من الكشف ما في تقرير مقفل", () => {
  const s = reopen(rollover(stable(), "2027-01-02"), "2027-01-05"), out = (x: State) => run(x, "horse.checkout", { exitDate: "2026-11-20", exitReason: "customer_request" }, "2027-01-06", H);
  assert.throws(() => out(s), /شهر 12\/2026 بعد هذا التاريخ محفوظ ومقفل/);
  assert.equal(horse(out(reopen(s, "2027-01-05", DEC))).status, "archived");
});
