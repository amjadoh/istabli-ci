// T-132 ب، البند 1: كل رقم يراه الموظف في شهر مقفل أو مفتوح للتعديل هو رقم مالك الإسطبل، والشهر الذي يصله بلا راتب ولا ملخص ولا صافي.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { accountRevision } from "../functions/src/accounts";
import { applyCommand, emptyState, employeeMonth, visibleState, type Actor, type Row, type State } from "../functions/src/domain";
import { expensePaid, expensePlan, horseFinance } from "../functions/src/finance";
import { monthState } from "../functions/src/month-state";
import { monthReceipts } from "../functions/src/receipt-cash";
import { monthLockedForStaff } from "../functions/src/staff-rules";
import { horseMonthBalance } from "../src/owner-statement";

mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-10T12:00:00Z") });
const NOV = "2026-11", TODAY = "2026-12-10", H = "barq_horse";
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" }, staff: Actor = { uid: "staff", role: "employee", displayName: "سالم" };
let seq = 0;
const run = (s: State, a: Actor, action: string, data: any, id: string | undefined, day: string) =>
  applyCommand(s, a, { action, ...(id ? { id } : {}), requestId: "pbm_" + String(++seq).padStart(5, "0"), data }, day + "T09:00:00Z");
const bill = (name: string, cost: number, extra: any = {}) => ({ name, cost, frequency: "monthly", startMonth: NOV, expenseKind: "operating", expenseCategory: "other",
  chargedTo: "stable", allocationScope: "all_active", horseIds: [], ...extra });
const idOf = (s: State, name: string) => s.expenses.find((e) => e.name === name)!.id;
/** نوفمبر مقفل: كهرباء 800، وراتب 2,500، ومكافأة سايس 150 على مالك برق، ودفعة 3,000. وبعد الإقفال ارتفعت الكهرباء إلى 1,000. */
function closed(from = emptyState(), november = (s: State) => s) {
  let s = applyCommand({ ...from, owners: [{ id: "fahd", displayName: "فهد" }] } as State, admin, { action: "horse.save", requestId: H, data: { name: "برق", ownerId: "fahd",
    status: "boarding", entryDate: "2026-11-01", dueDate: "2026-11-01", boardingFee: 3000, billingPolicy: "full_month", paymentTiming: "start", feeding: [] } }, "2026-11-01T06:00:00Z");
  s = run(s, admin, "expense.save", bill("كهرباء", 800), undefined, "2026-11-02");
  s = run(s, admin, "expense.save", bill("راتب سالم", 2500, { expenseCategory: "salary" }), undefined, "2026-11-02");
  s = run(s, admin, "expense.save", bill("راتب سايس برق", 150, { expenseCategory: "salary", frequency: "once", incurredAt: "2026-11-10", chargedTo: "owner", allocationScope: "selected", horseIds: [H] }), undefined, "2026-11-10");
  s = run(s, admin, "income.pay", { paymentType: "partial", periods: [], amount: 3000, paidAt: "2026-11-12", method: "cash", expectedRevision: accountRevision(s, s.horses[0]) }, H, "2026-11-12");
  s = run(november(s), admin, "finance.rollover", {}, undefined, "2026-12-01");
  return run(s, admin, "expense.save", bill("كهرباء", 1000), idOf(s, "كهرباء"), "2026-12-05");
}
/** فُتح نوفمبر للتعديل، وأُضيف له سباك 300. */
function reopened() {
  const s = run(closed(), admin, "finance.reopen", { month: NOV, reason: "فاتورة" }, undefined, "2026-12-06");
  return run(s, admin, "expense.save", bill("سباك", 300, { frequency: "once", startMonth: "", incurredAt: "2026-11-20" }), undefined, "2026-12-07");
}
/** حالة شاشة الموظف: كما في App.tsx (ms). */
const screen = (s: State): State => { const x = visibleState(s, staff); return { ...x, financialPeriods: (x.staffMonths || []).filter((p) => p.id === NOV) }; };
const figures = (x: State) => {
  const h = x.horses.find((r) => r.id === H)!, b = horseMonthBalance(x, h, NOV, TODAY);
  return { expenses: monthState(x, NOV).expenses.filter((e) => !e.accountChargeOnly && !String(e.name).includes("راتب")).map((e) => [e.name, expensePlan(x, e, NOV), expensePaid(x, e.id, NOV)])
    .sort((m, n) => String(m[0]).localeCompare(String(n[0]))), receipts: monthReceipts(x, NOV).total, balance: [b.total, b.late, b.expenses], outstanding: horseFinance(x, h, NOV).outstanding };
};
for (const [name, make, want] of [["مقفل", closed, 1], ["مفتوح للتعديل", reopened, 2]] as const)
  test(`نوفمبر ${name}: أرقام الموظف هي أرقام مالك الإسطبل`, () => {
    const s = make(), mine = figures(screen(s));
    assert.deepEqual(mine, figures(s));
    assert.equal(mine.expenses.length, want, "بطاقات المصروفات");
    assert.deepEqual(mine.expenses.find((x) => x[0] === "كهرباء"), ["كهرباء", 800, 0]);
    assert.equal(mine.balance[0], 150, "3,000 إيواء مسددة، وبقي 150 على المالك");
    assert.equal(monthLockedForStaff(visibleState(s, staff), NOV, TODAY + "T09:00:00Z"), true);
  });
test("خيل سُجّل بعد إقفال نوفمبر بتاريخ فيه: صفّه صفري عند الموظف كمالك الإسطبل", () => {
  const s = run(closed(), admin, "horse.save", { name: "نجمة", ownerId: "fahd", status: "boarding", entryDate: "2026-11-20", dueDate: "2026-11-20", boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "end", feeding: [] }, undefined, "2026-12-08");
  const late = s.horses.find((h) => h.name === "نجمة")!, of = (x: State) => { const f = horseFinance(x, late, NOV); return [f.total, f.other, f.outstanding, f.revenue]; };
  assert.deepEqual([of(screen(s)), of(s)], [[0, 0, 0, 0], [0, 0, 0, 0]]);
});
test("دفعة أُلغيت أو صُحّحت بعد إقفال نوفمبر: نوفمبر كما هو عند الاثنين، والفرق في ديسمبر (D-134، الحكم 1)", () => {
  const shut = closed(), receipt = shut.income[0], before = figures(shut);
  assert.deepEqual([before.receipts, before.balance[0], before.outstanding], [3000, 150, 150]);
  const change = (action: string, data: any) => run(shut, admin, action, { reason: "خطأ", expectedRevision: accountRevision(shut, shut.horses[0]), ...data }, receipt.id, "2026-12-09");
  for (const s of [change("income.void", {}), change("income.correct", { paymentType: "partial", periods: [], amount: 2000, paidAt: "2026-11-12", method: "bank" })]) {
    assert.deepEqual(figures(s), before, "مالك الإسطبل");
    assert.deepEqual(figures(screen(s)), before, "الموظف");
  }
});
test("رسوم الخيل ارتفعت بعد إقفال نوفمبر (من يناير): نوفمبر عند الموظف كما عند مالك الإسطبل", () => {
  const shut = closed(), before = figures(shut);
  const s = run(shut, admin, "horse.save", { name: "برق", ownerId: "fahd", status: "boarding", entryDate: "2026-11-01", dueDate: shut.horses[0].dueDate, boardingFee: 3500, feeFromMonth: "2027-01", billingPolicy: "full_month", paymentTiming: "start", feeding: [] }, H, "2026-12-09");
  assert.deepEqual([figures(s), figures(screen(s))], [before, before]);
});
test("خدمة في نوفمبر: اللقطة بلا سجلها (D-140)، فيأتي من الخيل نفسه، وخدمة ديسمبر لا تدخله عند الاثنين", () => {
  // حدادة 100 في 15/11: إيراد خدمات نوفمبر 100، وموعدها 1/12 فتبقى بعد نهايته (المتبقي 150 كما هو). وحدادة ثانية في ديسمبر لا تغيّره.
  let s = run(emptyState(), admin, "service.save", { kind: "horse", name: "حدادة", billing: "per_use", unit: "session", price: 100 }, undefined, "2026-10-30");
  s = closed(s, (x) => run(x, admin, "service.record", { serviceId: x.services[0].id, horseId: H, date: "2026-11-15", quantity: 1, expectedUnitPrice: 100 }, undefined, "2026-11-15"));
  const sent = employeeMonth(s.financialPeriods.find((p) => p.id === NOV));
  assert.doesNotMatch(JSON.stringify(sent), /serviceCharges|حدادة/);
  const before = figures(s);
  assert.deepEqual([before.balance, before.outstanding], [[150, 0, 150], 150]);
  const services = (x: State) => [horseFinance(x, x.horses[0], NOV).serviceExpected, horseMonthBalance(x, x.horses[0], NOV, TODAY).later];
  assert.deepEqual([services(s), services(screen(s))], [[100, 100], [100, 100]]);
  assert.deepEqual(figures(screen(s)), before);
  const more = run(s, admin, "service.record", { serviceId: s.services[0].id, horseId: H, date: "2026-12-08", quantity: 1, expectedUnitPrice: 100 }, undefined, "2026-12-09");
  assert.deepEqual([figures(more), figures(screen(more))], [before, before]);
  assert.deepEqual([services(more), services(screen(more))], [[100, 100], [100, 100]]);
});
test("الموظف يسدد مصروف شهر مقفل أو مفتوح للتعديل بالمبلغ الذي يراه، والرواتب مرفوضة", () => {
  const pay = (s: State, name: string, amount: number) => run(s, staff, "expense.pay", { amount, paidAt: TODAY, period: NOV, expectedRemaining: amount }, idOf(s, name), TODAY);
  const shut = closed(), open = reopened();
  assert.equal(expensePaid(pay(shut, "كهرباء", 800), idOf(shut, "كهرباء"), NOV), 800);
  assert.equal(expensePaid(pay(open, "كهرباء", 800), idOf(open, "كهرباء"), NOV), 800);
  assert.equal(expensePaid(pay(open, "سباك", 300), idOf(open, "سباك"), NOV), 300);
  assert.throws(() => pay(shut, "كهرباء", 1000), /تغير المبلغ المتبقي/);
  assert.throws(() => pay(shut, "راتب سالم", 2500), /الرواتب لمالك الإسطبل فقط/);
});
test("الشهر الذي يصل للموظف بلا راتب ولا ملخص ولا صافي ولا سجل تعديل", () => {
  for (const s of [closed(), reopened()]) {
    const sent = employeeMonth(s.financialPeriods.find((p) => p.id === NOV)), text = JSON.stringify(sent);
    assert.doesNotMatch(text, /راتب|salary|summary|"net"|"edits"|"margin"/);
    assert.match(text, /مبلغ محمّل على حساب الخيل/);
  }
  assert.equal(employeeMonth({ id: "2026-12", closed: false, basis: { horses: [], expenses: [], mealTypes: [] } } as Row), null);
});
test("ensureProfile employeeMonth: للموظف في إسطبله فقط، ويقرأ وثيقة شهر واحد وسداد مصروفاته", async (t) => {
  process.env.GCLOUD_PROJECT = "demo-stables"; process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: "demo-stables" });
  const { ensureProfile } = await import("../functions/src/index");
  const db = getFirestore(), email = "employee@example.test", uid = "staff", reads: string[] = [], member: Row = { email, role: "employee", disabled: false, membershipApproved: true } as any;
  const period = closed().financialPeriods.find((p) => p.id === NOV)!;
  t.mock.method(getAuth(), "getUser", async () => ({ uid, email, emailVerified: true, providerData: [{ providerId: "google.com" }] }));
  t.mock.method(db, "doc", (path: string) => ({ path }));
  t.mock.method(db, "collection", (path: string) => ({ where: (...by: unknown[]) => ({ path: path + "?" + by.join(" ") }) }));
  t.mock.method(db, "runTransaction", async (fn: any) => fn({ get: async (ref: { path: string }) => { reads.push(ref.path);
    return ref.path === "stables/stable-a/users/" + uid ? { exists: true, data: () => member } : ref.path.endsWith("/financialPeriods/" + NOV) ? { exists: true, id: NOV, data: () => period } : { exists: false, data: () => undefined, docs: [] }; } }));
  const call = (stableId: string, month: string) => ensureProfile.run({ auth: { uid, token: { auth_time: Math.floor(Date.now() / 1000), email_verified: true, firebase: { sign_in_provider: "google.com" } } },
    data: { stableId, view: "employeeMonth", month } } as any) as any;
  const got = await call("stable-a", NOV);
  assert.equal(got.saved.basis.expenses.find((e: Row) => e.name === "كهرباء").cost, 800);
  assert.doesNotMatch(JSON.stringify(got), /راتب|summary/);
  assert.deepEqual(reads, ["stables/stable-a/users/staff", "stables/stable-a/financialPeriods/" + NOV, "stables/stable-a/expensePayments?period == " + NOV]);
  assert.equal((await call("stable-a", "2026-10")).saved, null);
  await assert.rejects(call("stable-a", "../income")); await assert.rejects(call("stable-b", NOV));
  member.role = "owner"; await assert.rejects(call("stable-a", NOV));
});
