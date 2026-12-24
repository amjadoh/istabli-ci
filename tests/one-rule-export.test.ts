// إسطبلي (D-134، البند 7): ملف Excel لشهر مقفل من حالة الشهر نفسها التي في الشاشة: ما سُدّد من مصروفاته بعد إقفاله مسدد فيه، والملف واحد والشهر مقفل أو مفتوح للتعديل.
// كان ملف نوفمبر يكتب 800 «غير مسدد»، والشاشة 0.
import { mock, test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { bookingPolicy } from "../functions/src/services";
import { monthReceipts } from "../functions/src/receipt-cash";
import ExcelJS from "exceljs";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { accountRevision } from "../functions/src/accounts";
import { expensePaid, expensePlan } from "../functions/src/finance";
import { t } from "../src/i18n";

mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-10T12:00:00Z") });
const NOV = "2026-11", H = "barq_horse";
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
let seq = 0;
const run = (s: State, action: string, data: any, day: string, id?: string) => applyCommand(s, admin, { action, ...(id ? { id } : {}), requestId: "oxl_" + String(++seq).padStart(5, "0"), data }, `${day}T09:${String(seq % 60).padStart(2, "0")}:00Z`);
const horse = (name: string, day: string, id: string, s: State) => applyCommand(s, admin, { action: "horse.save", requestId: id, data: { name, ownerId: "fahd", status: "boarding", entryDate: "2026-11-01", dueDate: "2026-11-01", boardingFee: 1000,
  billingPolicy: "full_month", paymentTiming: "start", feeding: [] } }, day + "T06:00:00Z");
/** الأوراق بأسمائها وصفوفها، من ملف Excel الفعلي. */
async function book(tc: TestContext, s: State, month: string) {
  const kept = (["window", "localStorage", "document"] as const).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const), makeUrl = URL.createObjectURL;
  tc.after(() => { URL.createObjectURL = makeUrl; for (const [key, prop] of kept) if (prop) Object.defineProperty(globalThis, key, prop); else Reflect.deleteProperty(globalThis, key); });
  const fake = (key: string, value: unknown) => Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  let blob: Blob | undefined;
  fake("window", {}); fake("localStorage", { getItem: () => null }); fake("document", { documentElement: {}, createElement: () => ({ click() {} }) });
  URL.createObjectURL = (b: any) => { blob = b; return "blob:x"; };
  await (await import("../src/export")).exportExcel(s, month);
  const file = new ExcelJS.Workbook(); await file.xlsx.load(await blob!.arrayBuffer());
  return Object.fromEntries(file.worksheets.map((w) => { const rows: unknown[][] = []; w.eachRow((r) => rows.push((r.values as unknown[]).slice(1))); return [w.name, rows]; }));
}
/** نوفمبر: برق 1,000، وكهرباء 800 ونظافة 300 كل شهر، وشراء 20 بـ200 وصرف 5، ودفعة 500. ثم أُقفل. */
function november() {
  let s = horse("برق", "2026-11-01", H, { ...emptyState(), owners: [{ id: "fahd", displayName: "فهد" }] } as State);
  for (const [name, cost] of [["كهرباء", 800], ["نظافة", 300]])
    s = run(s, "expense.save", { name, cost, frequency: "monthly", startMonth: NOV, expenseKind: "operating", expenseCategory: "other", chargedTo: "stable", allocationScope: "all_active", horseIds: [] }, "2026-11-02");
  s = run(s, "meal.save", { name: "شعير", unit: "كيس", minThreshold: 1 }, "2026-11-02");
  s = run(s, "stock.purchase", { amount: 20, total: 200, paidAt: "2026-11-03", method: "cash" }, "2026-11-03", s.mealTypes[0].id);
  s = run(s, "stock.move", { type: "remove", amount: 5, reason: "صرف" }, "2026-11-10", s.mealTypes[0].id);
  s = run(s, "income.pay", { paymentType: "partial", periods: [], amount: 500, paidAt: "2026-11-20", method: "cash", expectedRevision: accountRevision(s, s.horses[0]) }, "2026-11-20", H);
  return run(s, "finance.rollover", {}, "2026-12-01");
}
const bill = (s: State, name = "كهرباء") => s.expenses.find((e) => e.name === name)!;
const paid = (s: State) => run(s, "expense.pay", { amount: 800, paidAt: "2026-12-05", period: NOV, expectedRemaining: 800 }, "2026-12-05", bill(s).id);

test("البند 7: كهرباء نوفمبر 800 سُدّدت 5 ديسمبر: ملف نوفمبر المقفل يكتبها مسددة، كشاشة المصروفات", async (tc) => {
  const s = paid(november()), e = bill(s), sheets = await book(tc, s, NOV);
  assert.deepEqual([expensePlan(s, e, NOV), expensePaid(s, e.id, NOV)], [800, 800]);
  assert.deepEqual(sheets[t("paymentsByPeriod")].find((r) => r[0] === "كهرباء")!.slice(1, 4), [800, 800, 0]);
  assert.deepEqual(sheets[t("expensePayments2")].filter((r) => r[0] === "كهرباء").map((r) => r.slice(1, 4)), [[800, "2026-12-05", NOV]]);
});
test("البند 7 والحكم 1: ملف نوفمبر واحد وهو مقفل، ومفتوح للتعديل، وبعد إعادة إقفاله، ولو صُحّح شراؤه ودفعته ومصروفه بعد الإقفال", async (tc) => {
  let s = paid(november());
  const bought = s.inventoryTransactions.find((x) => x.movementKind === "purchase")!.id;
  s = run(s, "stock.purchase.correct", { amount: 20, total: 300, reason: "فاتورة", expectedCorrectionId: bought }, "2026-12-06", bought);
  s = run(s, "income.void", { reason: "خطأ", expectedRevision: accountRevision(s, s.horses[0]) }, "2026-12-06", s.income[0].id);
  s = run(s, "expense.save", { ...bill(s, "نظافة"), cost: 400 }, "2026-12-07", bill(s, "نظافة").id);
  s = run(horse("نجمة", "2026-12-07", "star_horse", s), "stock.move", { type: "remove", amount: 3, reason: "صرف" }, "2026-12-08", s.mealTypes[0].id);
  const open = run(s, "finance.reopen", { month: NOV, reason: "مراجعة" }, "2026-12-09"), again = run(open, "finance.reclose", { month: NOV }, "2026-12-09");
  const was = await book(tc, s, NOV);
  // المتوفر آخر نوفمبر 15 (لا 12 بعد صرف ديسمبر)، ودفعة نوفمبر 500 بلا تسوية ديسمبر.
  assert.equal(was[t("inventory")][1][2], 15);
  assert.deepEqual(was[t("paymentsReceivedAndAdjustments")].slice(1).map((r) => r[4]), [500]);
  for (const [name, state] of [["مفتوح", open], ["أُعيد إقفاله", again]] as const) {
    const now = await book(tc, state, NOV);
    now[t("financialSummary")][0][0] = String(now[t("financialSummary")][0][0]).replace(t("notClosed"), "");
    for (const sheet of new Set([...Object.keys(was), ...Object.keys(now)])) assert.deepEqual(now[sheet], was[sheet], `${name}: ${sheet}`);
  }
});
test("ورقة «الدفعات المستلمة» فيها دفعات الزوار: مجموعها = سطر الملخص = عنوان الصفحة", async (tc) => {
  let s = horse("برق", "2026-11-01", H, { ...emptyState(), owners: [{ id: "fahd", displayName: "فهد" }] } as State);
  s = run(s, "service.save", { kind: "booking", name: "ركوب", duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "07:00", to: "21:00", capacity: 9, visitorPrice: 200, ownerFree: true, ownerPrice: 0, policy: { freeHours: 0, noShow: "full" } }, "2026-11-02");
  const svc = s.services[0] as any;
  s = run(s, "booking.create", { who: "visitor", visitorName: "ليان", visitorPhone: "0550000201", serviceId: svc.id, date: "2026-11-20", time: "19:00", acceptPolicy: true, expectedPrice: 200, expectedPolicy: bookingPolicy(svc, 200, "visitor").text }, "2026-11-19");
  s = run(s, "booking.attendance", { attended: true }, "2026-11-21", s.bookings[0].id);
  s = run(s, "visitor.payment", { amount: 200, method: "cash", paidAt: "2026-11-21" }, "2026-11-21", s.visitorAccounts[0].id);
  s = run(s, "income.pay", { paymentType: "partial", periods: [], amount: 1000, paidAt: "2026-11-20", method: "cash", expectedRevision: accountRevision(s, s.horses[0]) }, "2026-11-21", H);
  const sheets = await book(tc, s, NOV);
  const line = sheets[t("financialSummary")].find((r) => r[0] === t("paymentsReceived"))![1];
  const sum = sheets[t("paymentsReceived")].slice(1).reduce((n: number, r) => n + Number(r[2] || 0), 0);
  assert.deepEqual([monthReceipts(s, NOV).total, line, sum], [1200, 1200, 1200]);
});
