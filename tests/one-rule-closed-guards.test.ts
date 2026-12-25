// إسطبلي (D-134، مراجعة أسترا 24 ديسمبر): ما يحمي الشهر المحفوظ: بداية الحسابات، وإعادة الإقفال المتكررة، والخروج بتاريخ قبل شهر مقفل، والبيانات التي يقرؤها الخادم.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type Row, type State } from "../functions/src/domain";
import { needs } from "../functions/src/operate-needs";
import { ACCOUNTING_START_AFTER_CLOSED } from "../functions/src/accounting-start-shift";
import { describeServerMessage, renderServerMessage } from "../functions/src/server-messages";
import { financialSummary } from "../functions/src/finance";
import { horseAccount } from "../functions/src/accounts";
import { stableOwes } from "../functions/src/account-deletion";
import { monthState } from "../functions/src/month-state";
import { stockWindow } from "../functions/src/stock-values";
import { horseMonthBalance } from "../src/owner-statement";
import { figureChanges } from "../src/monthly-dashboard";

mock.timers.enable({ apis: ["Date"], now: new Date("2027-01-20T12:00:00Z") });
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
let seq = 0;
const run = (s: State, action: string, data: Row | object, day: string, id?: string) => applyCommand(s, admin, { action, ...(id ? { id } : {}), requestId: "ocg_" + String(++seq).padStart(5, "0"), data: data as any }, day + "T09:00:00Z");
/** الأمر كما ينفذه الخادم: بمجموعاته وحدها. */
const served = (s: State, action: string, data: Row | object, day: string, id?: string) => run({ ...emptyState(), ...Object.fromEntries(needs[action].map((name) => [name, (s as any)[name]])) } as State, action, data, day, id);
const owners = [{ id: "fahd", displayName: "فهد" }] as any;
const terms = { ownerId: "fahd", status: "boarding", boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "end", feeding: [] };
const cost = (name: string, value: number, month: string, extra = {}) => ({ name, cost: value, frequency: "monthly", startMonth: month, expenseKind: "operating", expenseCategory: "other", chargedTo: "stable", allocationScope: "all_active", horseIds: [], ...extra });
const start = { accountingStartDate: "2026-11-01" }, december = { boardingDueTiming: "end", boardingBasis: "full_month", accountingStartMonth: "2026-12" };

test("بداية الحسابات لا تتقدم بعد شهر مفتوح للتعديل، كالمقفل: كهرباء نوفمبر 800 كانت تختفي من حسابه", () => {
  let s: State = { ...emptyState(), owners, settings: [{ id: "main", ...start, inventoryPurchasesFromExpenses: true }] as any };
  s = run(run(s, "expense.save", cost("كهرباء", 800, "2026-11"), "2026-11-05"), "finance.rollover", {}, "2026-12-01");
  const move = (x: State) => served(x, "stable.setup", december, "2026-12-06");
  assert.throws(() => move(s), new RegExp(ACCOUNTING_START_AFTER_CLOSED), "مقفل");
  s = run(s, "finance.reopen", { month: "2026-11", reason: "تصحيح" }, "2026-12-05");
  assert.throws(() => move(s), new RegExp(ACCOUNTING_START_AFTER_CLOSED), "مفتوح للتعديل");
});
test("الخادم يقرأ المصروفات قبل تقديم بداية الحسابات: علاج 400 على مالك خيل في نوفمبر لا يسقط من كشفه", () => {
  let s: State = { ...emptyState(), owners, settings: [{ id: "main", ...start }] as any };
  s = run(s, "horse.save", { ...terms, name: "برق", entryDate: "2026-11-01", dueDate: "2026-12-01" }, "2026-11-02");
  const h = s.horses[0];
  s = run(s, "expense.save", { name: "علاج", cost: 400, frequency: "once", expenseKind: "operating", chargedTo: "owner", allocationScope: "selected", horseIds: [h.id], incurredAt: "2026-11-10" }, "2026-11-10");
  // سجل قديم: حصة الخيل في المصروف وحده، لا في ملفه.
  s = { ...s, horses: s.horses.map((x) => ({ ...x, accountExtras: [] })), financialPeriods: [] };
  assert.throws(() => served(s, "stable.setup", december, "2026-12-05"), /«برق» مبلغًا متبقيًا 400\.00/);
});
test("إعادة الإقفال السادسة لإسطبل بـ40 خيلًا و34 مصروفًا مقبولة (كانت الرابعة تُرفض لحجم التقرير)، وآخر نسخة سابقة كاملة", () => {
  let s: State = { ...emptyState(), owners };
  for (let i = 0; i < 40; i++) s = run(s, "horse.save", { ...terms, name: "خيل الإسطبل " + i, entryDate: "2026-11-01", dueDate: "2026-11-01" }, "2026-11-01");
  for (let i = 0; i < 34; i++) s = run(s, "expense.save", cost("مصروف تشغيل الإسطبل " + i, 100 + i, "2026-11"), "2026-11-02");
  s = run(run(s, "finance.rollover", {}, "2026-12-01"), "finance.snapshot", { month: "2026-11" }, "2026-12-02");
  for (let i = 0; i < 6; i++) s = run(run(s, "finance.reopen", { month: "2026-11", reason: "تصحيح" }, "2026-12-03"), "finance.reclose", { month: "2026-11" }, "2026-12-03");
  const report = s.financialReports[0], size = (x: unknown) => new TextEncoder().encode(JSON.stringify(x)).length;
  assert.equal(report.previousVersions.length, 5);
  assert.ok(size(report) < 900000, String(size(report)));
  assert.equal(report.previousVersions.at(-1).summary.horses.length, 40);
  assert.deepEqual([report.previousVersions[0].summary.horses, report.previousVersions[0].summary.total], [undefined, financialSummary(s, "2026-11", "2026-12-03").total], "الأقدم بأرقامه الرئيسية");
});
test("خروج بتاريخ في نوفمبر المفتوح وديسمبر مقفل: الرسالة تسمّي ديسمبر، بالعربي والإنجليزي", () => {
  let s = run({ ...emptyState(), owners } as State, "horse.save", { ...terms, name: "برق", entryDate: "2026-11-01", dueDate: "2026-11-01" }, "2026-11-01");
  s = run(run(s, "finance.rollover", {}, "2027-01-02"), "finance.reopen", { month: "2026-11", reason: "تصحيح" }, "2027-01-05");
  const text = "شهر 12/2026 بعد هذا التاريخ محفوظ ومقفل؛ يلزم فتحه للتعديل أولًا";
  assert.throws(() => run(s, "horse.checkout", { exitDate: "2026-11-20", exitReason: "customer_request" }, "2027-01-06", s.horses[0].id), { message: text });
  assert.deepEqual(["ar", "en"].map((x) => renderServerMessage(describeServerMessage(text), x as "ar" | "en")), [text, "Month 12/2026 after this date is saved and closed. Reopen it for editing first."]);
});
test("تثبيت السجل الافتتاحي لا يستبدل شهرًا مفتوحًا للتعديل، ولا يضيع سجل تعديله", () => {
  let s: State = { ...emptyState(), owners, settings: [{ id: "main", ...start }] as any };
  s = run(run(s, "expense.save", cost("كهرباء", 800, "2026-11"), "2026-11-05"), "finance.rollover", {}, "2026-12-01");
  s = run(run(s, "finance.reopen", { month: "2026-11", reason: "تصحيح" }, "2026-12-05"), "finance.freeze-history", {}, "2026-12-06");
  assert.deepEqual(s.financialPeriods.filter((p) => p.id === "2026-11").map((p) => [p.closed, p.reopened, p.edits.length]), [[false, true, 1]]);
  assert.equal(run(s, "finance.reclose", { month: "2026-11" }, "2026-12-07").financialPeriods.find((p) => p.id === "2026-11")!.closed, true);
});
test("حقل ناقص في سجل قديم لا يوقف حفظ العملية", async () => {
  process.env.GCLOUD_PROJECT = "demo-stables";
  process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: "demo-stables" });
  await import("../functions/src/index");
  const { getFirestore } = await import("firebase-admin/firestore");
  assert.equal((getFirestore() as any)._settings.ignoreUndefinedProperties, true);
});

// المراجعة الثانية (24 ديسمبر).
test("إرجاع بداية الحسابات إلى أكتوبر ونوفمبر مقفل: تقريره وبطاقته 1,000 كما أُقفل (كانت البطاقة 2,000)، ومتى فُتح صارا 2,000", () => {
  let s: State = { ...emptyState(), owners, settings: [{ id: "main", ...start }] as any };
  s = run(s, "horse.save", { ...terms, name: "برق", entryDate: "2026-10-01", dueDate: "2026-10-01" }, "2026-11-02");
  s = run(s, "finance.rollover", {}, "2026-12-01");
  const nov = (x: State) => [financialSummary(x, "2026-11", "2026-12-10").outstanding, horseMonthBalance(x, x.horses[0], "2026-11", "2026-12-10").total];
  assert.deepEqual(nov(s), [1000, 1000]);
  s = served(s, "stable.setup", { ...december, accountingStartMonth: "2026-10" }, "2026-12-05");
  assert.deepEqual(nov(s), [1000, 1000]);
  assert.deepEqual(nov(run(s, "finance.reopen", { month: "2026-11", reason: "تصحيح" }, "2026-12-06")), [2000, 2000]);
});
test("حذف حساب مالك الإسطبل وعليه كهرباء نوفمبر 800: يُمنع، حُفظ الشهر أو لم يُحفظ، ولو نُقلت بداية المصروف بعده", () => {
  const paid = (s: State, month: string, cost = 800) => run(s, "expense.pay", { period: month, expectedRemaining: cost, amount: cost, paidAt: "2026-12-08" }, "2026-12-08", s.expenses[0].id);
  // لم يُحفظ نوفمبر: الحسابات جُهزت في ديسمبر ببداية نوفمبر، وسُدد ديسمبر وحده.
  let s: State = { ...emptyState(), owners };
  s = served(s, "stable.setup", { ...december, accountingStartMonth: "2026-11" }, "2026-12-02");
  s = paid(run(s, "expense.save", cost("كهرباء", 800, "2026-11"), "2026-12-03"), "2026-12");
  assert.equal(stableOwes(s, "2026-12-10"), true);
  assert.equal(stableOwes(paid(s, "2026-11"), "2026-12-10"), false, "سُدد الشهران");
  // حُفظ نوفمبر، ثم نُقلت بداية المصروف إلى ديسمبر.
  let saved = run(run({ ...emptyState(), owners } as State, "expense.save", cost("كهرباء", 800, "2026-11"), "2026-11-05"), "finance.rollover", {}, "2026-12-01");
  saved = run(saved, "expense.start", { startDate: "2026-12-01", reason: "من ديسمبر" }, "2026-12-02", saved.expenses[0].id);
  assert.equal(stableOwes(paid(saved, "2026-12"), "2026-12-10"), true);
});
test("سند قديم لدورة 5 نوفمبر، والخيل طلع 1 نوفمبر ثم رجع 5 ديسمبر: لا تعود رسوم نوفمبر", () => {
  let s = run({ ...emptyState(), owners } as State, "horse.save", { ...terms, name: "برق", entryDate: "2026-10-05", dueDate: "2026-10-05" }, "2026-10-05");
  const h = s.horses[0];
  s = { ...s, income: [{ id: "old", horseId: h.id, ownerId: "fahd", amount: 1000, dueDate: "2026-11-05", collectedAt: "2026-10-31", status: "collected" }] };
  const november = (x: State) => horseAccount(x, x.horses[0], "2026-12-31").items.filter((i) => i.month === "2026-11" || i.dueDate.startsWith("2026-11")).reduce((n, i) => n + i.amount, 0);
  s = run(s, "horse.checkout", { exitDate: "2026-11-01", exitReason: "customer_request" }, "2026-11-01", h.id);
  assert.equal(november(s), 0);
  s = run(s, "horse.restore", { entryDate: "2026-12-05" }, "2026-12-05", h.id);
  assert.equal(november(s), 0);
});
/** نوفمبر: شراء 10 بـ100، ثم أُقفل. */
function barley() {
  let s = run({ ...emptyState(), owners } as State, "meal.save", { name: "شعير", unit: "كيس", minThreshold: 1 }, "2026-11-01");
  s = run(s, "stock.purchase", { amount: 10, total: 100, paidAt: "2026-11-05", method: "cash" }, "2026-11-05", s.mealTypes[0].id);
  return { s: run(s, "finance.rollover", {}, "2026-12-01"), meal: s.mealTypes[0].id as string, bill: s.inventoryTransactions[0].id as string };
}
test("سعر الصنف في نوفمبر المفتوح من فاتورة نوفمبر وتصحيحها، لا من شراء ديسمبر", () => {
  const { s: closed, meal, bill } = barley(), price = (x: State) => monthState(x, "2026-11").mealTypes[0].pricePerUnit;
  let s = run(closed, "finance.reopen", { month: "2026-11", reason: "تصحيح" }, "2026-12-02");
  s = run(s, "stock.purchase", { amount: 5, total: 100, paidAt: "2026-12-03", method: "cash" }, "2026-12-03", meal);
  assert.deepEqual([price(s), s.mealTypes[0].pricePerUnit], [10, 20]);
  const corrected = run(s, "stock.purchase.correct", { amount: 10, total: 150, reason: "فاتورة", expectedCorrectionId: bill }, "2026-12-04", bill);
  assert.deepEqual([price(corrected), price(run(corrected, "finance.reclose", { month: "2026-11" }, "2026-12-05"))], [15, 15]);
  assert.equal(price(run(s, "stock.purchase", { amount: 2, total: 40, paidAt: "2026-11-20", method: "cash" }, "2026-12-04", meal)), 20, "شراء ثانٍ في نوفمبر بسعر 20");
});
test("حركة قديمة بلا معرّف صنف ولا قيمة: مخزون الشهر مجهول، لا رقم يبدو مؤكدًا", () => {
  const { s } = barley();
  assert.equal(stockWindow(s, "2026-11").stockValue, 100);
  const lost = { ...s, inventoryTransactions: [...s.inventoryTransactions, { id: "old", type: "remove", amount: 5, createdAt: "2026-12-02T09:00:00Z" }] } as State;
  assert.equal(stockWindow(lost, "2026-11").stockValue, null);
});
test("كمية المخزون في تقرير نوفمبر المقفل تبقى 10 بعد تصحيح شراء أكتوبر، ومتى فُتح انتقل إليه التصحيح", () => {
  let s = run({ ...emptyState(), owners } as State, "meal.save", { name: "شعير", unit: "كيس", minThreshold: 1 }, "2026-10-01");
  const meal = s.mealTypes[0].id;
  s = run(s, "stock.purchase", { amount: 10, total: 100, paidAt: "2026-10-05", method: "cash" }, "2026-10-05", meal);
  const bill = s.inventoryTransactions[0].id;
  s = run(run(run(s, "finance.rollover", {}, "2026-11-01"), "finance.rollover", {}, "2026-12-01"), "finance.reopen", { month: "2026-10", reason: "تصحيح" }, "2026-12-02");
  s = run(run(s, "stock.purchase.correct", { amount: 20, total: 200, reason: "فاتورة", expectedCorrectionId: bill }, "2026-12-03", bill), "finance.reclose", { month: "2026-10" }, "2026-12-03");
  const nov = (x: State) => { const f: any = financialSummary(x, "2026-11", "2026-12-10"); return [f.stockQuantities[meal], f.stockValue]; };
  assert.deepEqual([nov(s), nov(run(s, "finance.reopen", { month: "2026-11", reason: "تصحيح" }, "2026-12-04"))], [[10, 100], [20, 200]]);
});
test("سجل التعديل يكتب ما تغيّر وحده، ومنه المتبقي وقيمة المخزون", () => {
  assert.equal(figureChanges({ revenue: 1000, total: 50, outstanding: 2000, stockValue: 100 } as any, { revenue: 1000, total: 50, outstanding: 1400, stockValue: 200 } as any).replace(/[\u2066-\u2069]/g, ""),
    "المتبقي على الملاك قبل: 2,000.00 ر.س، وبعد: 1,400.00 ر.س · قيمة المخزون قبل: 100.00 ر.س، وبعد: 200.00 ر.س");
  assert.equal(figureChanges({ revenue: 1000, outstanding: 0 } as any, { revenue: 1000, outstanding: 0, stockValue: 5 } as any), "لم يتغير أي مبلغ.", "سجل قديم بلا قيمة مخزون");
});
