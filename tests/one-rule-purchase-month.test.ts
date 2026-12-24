// إسطبلي (D-134، الحكم 5، البند 5، وD-014): شهر شراء المخزون = تاريخ الشراء، في التكلفة والسداد والقائمة وقيمة المخزون. كانت ثلاث قواعد: «الفترة»، وتاريخ الفاتورة، ويوم التسجيل:
// صفحة ديسمبر عنوانها 100 وقائمتها 0، وشراء 200 سُجّل في نوفمبر المفتوح للتعديل يترك «متوفر» نوفمبر 100 بدل 300.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { purchasePeriod } from "../functions/src/dates";
import { consumeScheduledFeeding, returnedByExit } from "../functions/src/feeding-stock";
import { expensePaid, financialSummary } from "../functions/src/finance";
import { monthlyOverview } from "../functions/src/monthly-overview";
import { stockQuantityAt } from "../functions/src/stock-values";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";

mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-24T12:00:00Z") });
const NOV = "2026-11", DEC = "2026-12", JAN = "2027-01";
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
let seq = 0;
const run = (s: State, action: string, data: any, day: string, id?: string) => applyCommand(s, admin, { action, ...(id ? { id } : {}), requestId: "opm_" + String(++seq).padStart(5, "0"), data }, `${day}T09:${String(seq % 60).padStart(2, "0")}:00Z`);
const barley = () => run(emptyState(), "meal.save", { name: "شعير", unit: "كيس", minThreshold: 1 }, "2026-11-02");
const buy = (s: State, amount: number, total: number, paidAt: string, day = paidAt, extra = {}) => run(s, "stock.purchase", { amount, total, paidAt, method: "cash", ...extra }, day, s.mealTypes[0].id);
const F = (s: State, m: string) => financialSummary(s, m, "2026-12-24");
/** افتتاحي + مشتريات − صرف − فرق = متوفر. */
const stock = (s: State, m: string) => { const f = F(s, m), c = f.consumption; assert.equal(f.openingStockValue! + f.invoicePurchases - c.feed - c.manual - c.countDifference, f.stockValue, "معادلة " + m); return [f.openingStockValue, f.invoicePurchases, f.purchases, f.inventoryPaid, f.stockValue]; };
const listed = (s: State, m: string) => s.inventoryTransactions.filter((t) => t.movementKind === "purchase" && purchasePeriod(t.paidAt) === m).reduce((n, t) => n + t.total, 0);

test("البند 5: شراء 24/12 و«الفترة» يناير من نسخة أقدم: في ديسمبر كله، والعنوان مجموع القائمة", () => {
  const s = buy(barley(), 10, 100, "2026-12-24", undefined, { costPeriod: JAN });
  assert.deepEqual([s.expenses[0].costPeriod, s.expensePayments[0].period, s.inventoryTransactions[0].costPeriod], [DEC, DEC, DEC]);
  assert.deepEqual([stock(s, DEC), stock(s, JAN)], [[0, 100, 100, 100, 100], [100, 0, 0, 0, 100]]);
  assert.deepEqual([listed(s, DEC), listed(s, JAN)], [F(s, DEC).invoicePurchases, F(s, JAN).invoicePurchases]);
  const bill = s.inventoryTransactions[0].id, fixed = run(s, "stock.purchase.correct", { amount: 12, total: 120, reason: "فاتورة", expectedCorrectionId: bill }, "2026-12-24", bill);
  assert.deepEqual([stock(fixed, DEC), stock(fixed, JAN)], [[0, 120, 120, 120, 120], [120, 0, 0, 0, 120]]);
});
test("البند 5: سجل قديم فترته يناير وتاريخه ديسمبر يُحسب ويُسدَّد بتاريخه، وتصحيحه كذلك", () => {
  const s = buy(barley(), 10, 100, "2026-12-24"), bill = s.inventoryTransactions[0].id;
  s.expenses[0].costPeriod = s.expensePayments[0].period = s.inventoryTransactions[0].costPeriod = JAN;
  assert.deepEqual([stock(s, DEC), stock(s, JAN)], [[0, 100, 100, 100, 100], [100, 0, 0, 0, 100]]);
  assert.deepEqual([expensePaid(s, s.expenses[0].id, DEC), monthlyOverview(s, DEC, "2026-12-24").unpaid, F(s, DEC).unpaidExpenseCount], [100, 0, 0]);
  // تصحيح سُجّل بالقاعدة السابقة حفظ شهر التسوية يناير بلا إقفال: قيمته مع الشراء نفسه.
  const old = run(s, "stock.purchase.correct", { amount: 12, total: 120, reason: "فاتورة", expectedCorrectionId: bill }, "2026-12-24", bill);
  old.inventoryTransactions.at(-1)!.settlementPeriod = JAN;
  assert.deepEqual([stock(old, DEC), stock(old, JAN)], [[0, 120, 120, 120, 120], [120, 0, 0, 0, 120]]);
});
test("البند 5: فاتورة 20/11 بـ200 سُجّلت 5 ديسمبر ونوفمبر مفتوح للتعديل: قيمتها في مخزون نوفمبر (300)، وافتتاحي ديسمبر 300", () => {
  let s = run(buy(barley(), 10, 100, "2026-11-06"), "finance.rollover", {}, "2026-12-01");
  s = buy(run(s, "finance.reopen", { month: NOV, reason: "فاتورة منسية" }, "2026-12-04"), 20, 200, "2026-11-20", "2026-12-05");
  for (const x of [s, run(s, "finance.reclose", { month: NOV }, "2026-12-06")]) assert.deepEqual([stock(x, NOV), stock(x, DEC)], [[0, 300, 300, 300, 300], [300, 0, 0, 0, 300]]);
});
test("البند 5: تغذية أُعيدت بخروج بتاريخ أسبق تعود إلى مخزون شهرها كما تخرج من تكلفته، قيمةً وكمية (كان «بقي في المخزن» نوفمبر 255 والمعادلة 305)", () => {
  let s = buy(barley(), 40, 400, "2026-11-01"), day = "2026-11-02";
  const meal = s.mealTypes[0].id, H = "barq_horse";
  s = applyCommand({ ...s, owners: [{ id: "fahd", displayName: "فهد" }] }, admin, { action: "horse.save", requestId: H, data: { name: "برق", ownerId: "fahd", status: "boarding", entryDate: "2026-11-01", dueDate: "2026-11-01", boardingFee: 1000,
    billingPolicy: "per_day", paymentTiming: "end", feeding: [{ mealTypeId: meal, quantity: 0.5, frequency: "daily" }] } }, "2026-11-01T10:00:00Z");
  s = run(s, "stock.reconcile", { actualQuantity: 40, reason: "تفعيل", activate: true }, "2026-11-01", meal);
  for (; day <= "2026-12-09"; day = new Date(Date.parse(day) + 86400000).toISOString().slice(0, 10)) s = consumeScheduledFeeding(s, day, day + "T21:00:00Z");
  const feed = (x: State, m: string) => [stock(x, m).at(-1), F(x, m).consumption.feed, stockQuantityAt(x, meal, m)];
  // نصف كيس بـ5 كل يوم: 29 يومًا في نوفمبر و9 في ديسمبر.
  s = run(run(s, "finance.rollover", {}, "2026-12-10"), "finance.reopen", { month: NOV, reason: "خروج منسي" }, "2026-12-10");
  assert.deepEqual([feed(s, NOV), feed(s, DEC)], [[255, 145, 25.5], [210, 45, 21]]);
  s = run(s, "horse.checkout", { exitDate: "2026-11-20", exitReason: "customer_request" }, "2026-12-10", H);
  assert.deepEqual([feed(s, NOV), feed(s, DEC)], [[305, 95, 30.5], [305, 0, 30.5]]);
  // كان الخروج خطأ (D-125): الاستعادة لا تصرف التغذية من جديد (قد تُصرف لغيره أو تُجرد بينهما)، فيقول النموذج ما عاد إلى المخزون ليُجرد.
  assert.deepEqual(returnedByExit(s, s.horses[0]), [{ name: "شعير", unit: "كيس", amount: 9.5 }]);
  const restored = run(s, "horse.restore", { entryDate: "2026-11-20" }, "2026-12-10", H);
  assert.deepEqual([returnedByExit(restored, restored.horses[0]), feed(restored, NOV), feed(restored, DEC)], [[], [305, 95, 30.5], [305, 0, 30.5]]);
  const counted = run(restored, "stock.reconcile", { actualQuantity: 21, reason: "جرد" }, "2026-12-10", meal);
  assert.deepEqual([stock(counted, DEC).at(-1), F(counted, DEC).consumption.countDifference], [210, 95], "الجرد يسجل الفرق 95.00 تكلفة في شهره");
});
test("البند 5: نموذج شراء المخزون بلا حقل «الفترة»، ونصه بالعربي والإنجليزي، والقائمة بتاريخ الشراء", () => {
  const app = readFileSync("src/App.tsx", "utf8"), form = app.slice(app.indexOf("const purchase = "), app.indexOf("const correctPurchase = "));
  assert.ok(form.includes('name: "paidAt"') && form.includes('message("purchaseDateSetsItsMonth")'));
  assert.doesNotMatch(app, /costPeriod(?!\?message)/, "«الفترة» المحفوظة لا تُقرأ إلا لتمييز سجل سابق");
  assert.ok(ar.purchaseDateSetsItsMonth && en.purchaseDateSetsItsMonth);
  assert.deepEqual(Object.entries(ar).filter(([key, text]) => key !== "periodCovered" && text.includes("يخص فترة")), [], "ولا تذكره التعليمات");
});
