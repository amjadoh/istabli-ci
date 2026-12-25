// إسطبلي (D-139، قرار أمجد ٢٥ ديسمبر): «مستحقات الملاك المتأخرة» للملاك وحدهم، وما على الإسطبل سداده سطر منفصل في الرئيسية يفتح ما لم يُسدَّد من كل الأشهر.
import { screen } from "./screen";
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyCommand, emptyState, visibleState, type Actor, type State } from "../functions/src/domain";
import { unpaidExpenses } from "../functions/src/monthly-overview";

const DAY = "2026-12-24";
mock.timers.enable({ apis: ["Date"], now: new Date(DAY + "T09:00:00Z") });
const { UnpaidLink, UnpaidExpenses } = await import("../src/follow-up-ui");
const { ar } = await import("../src/i18n/ar");
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" }, staff: Actor = { uid: "emp", role: "employee", displayName: "سالم" };
let seq = 0;
const run = (s: State, a: Actor, action: string, data: object, id?: string, at = DAY + "T09:00:00Z") => applyCommand(s, a, { action, id, requestId: "unpaid_request_" + ++seq, data }, at);
const cost = (name: string, amount: number, extra: object = {}) => ({ name, cost: amount, frequency: "monthly", allocationScope: "all_active", horseIds: [], ...extra });
/** راتب 3,000 شهريًا، وكهرباء 640 دُفع منها 400، وصيانة 250 مرة واحدة: المتبقي 3,000 + 240 + 250 = 3,490. */
function stable() {
  let s = run(emptyState(), admin, "expense.save", cost("راتب السائس", 3000, { expenseCategory: "salary" }));
  s = run(s, admin, "expense.save", cost("كهرباء", 640));
  s = run(s, admin, "expense.save", cost("صيانة مضخة", 250, { frequency: "once", incurredAt: "2026-12-10" }));
  const power = s.expenses.find((e) => e.name === "كهرباء")!;
  return run(s, admin, "expense.pay", { amount: 400, paidAt: DAY, period: "2026-12", expectedRemaining: 640 }, power.id);
}
const payables = (s: State, a: Actor) => { const rows = unpaidExpenses(visibleState(s, a), "2026-12"); return { rows, total: rows.reduce((n, x) => n + x.remaining, 0) }; };
const items = (s: State, a: Actor) => payables(s, a).rows.map((row) => [row.name, row.period, row.remaining]);

test("مالك الإسطبل يرى ما لم يُسدَّد مع الرواتب، والموظف بلا رواتب (P-047)", () => {
  const s = stable();
  assert.deepEqual([items(s, admin).sort(), payables(s, admin).total], [[["راتب السائس", "2026-12", 3000], ["صيانة مضخة", "2026-12", 250], ["كهرباء", "2026-12", 240]], 3490]);
  assert.deepEqual([items(s, staff).sort(), payables(s, staff).total], [[["صيانة مضخة", "2026-12", 250], ["كهرباء", "2026-12", 240]], 490]);
});
test("سطر الرئيسية: العدد، واسمه بحسب من يراه، ولا يظهر إن سُدّد كل شيء", async () => {
  const s = stable();
  let opened = 0;
  const row = (state: State, a: Actor) => screen(UnpaidLink, { rows: payables(state, a).rows, admin: a.role === "admin", onOpen: () => { opened++; } });
  assert.deepEqual(row(s, admin).buttons(), ["رواتب ومصروفات لم تُسدَّد 3"]);
  assert.deepEqual(row(s, staff).buttons(), ["مصروفات لم تُسدَّد 2"]);
  await row(s, admin).press("رواتب ومصروفات لم تُسدَّد 3");
  assert.equal(opened, 1);
  let paid = s;
  for (const x of payables(s, admin).rows) paid = run(paid, admin, "expense.pay", { amount: x.remaining, paidAt: DAY, period: x.period, expectedRemaining: x.remaining }, x.expenseId);
  assert.deepEqual([payables(paid, admin).rows, row(paid, admin).html()], [[], ""]);
});
test("صفحته: كل بند باسمه وشهره والباقي عليه، ويُسدَّد من مكانه، و«الكل» يعيد المصروفات", async () => {
  const s = stable(), { rows } = payables(s, admin), asked: unknown[][] = [];
  const page = screen(UnpaidExpenses, { rows, admin: true, onPay: (row: { name: string; period: string; remaining: number }) => { asked.push([row.name, row.period, row.remaining]); }, onAll: () => { asked.push(["الكل"]); } });
  assert.match(page.text(), /غير مسدد 3,490\.00 ر\.س/);
  assert.match(page.text(), /كهرباء 240\.00 ر\.س ديسمبر 2026 · دُفع: 400\.00 ر\.س/);
  assert.match(page.text(), /راتب السائس 3,000\.00 ر\.س ديسمبر 2026 تسجيل سداد مصروف/, "بلا «دُفع» لما لم يُدفع منه شيء");
  for (const nth of [0, 1, 2]) await page.press("تسجيل سداد مصروف", nth);
  await page.press("الكل");
  assert.deepEqual(asked, [...rows.map((row) => [row.name, row.period, row.remaining]), ["الكل"]]);
  assert.match(screen(UnpaidExpenses, { rows: [], admin: true, onPay: () => {}, onAll: () => {} }).text(), /لا توجد مبالغ غير مسددة\.$/);
});
test("شهر سابق لم يُسدَّد يبقى ظاهرًا باسمه مع الحالي", () => {
  let s = run(emptyState(), admin, "expense.save", cost("صيانة سياج", 180, { frequency: "once", incurredAt: "2026-11-12" }), undefined, "2026-11-12T09:00:00Z");
  s = run(s, admin, "expense.save", cost("كهرباء", 640));
  assert.deepEqual(items(s, admin).filter(([name]) => name === "صيانة سياج"), [["صيانة سياج", "2026-11", 180]]);
});
test("مصروف شهري بدأ من أكتوبر: كل شهر لم يُسدَّد يظهر للموظف كمالك الإسطبل، بعد إقفال أشهره وبلا أشهر محفوظة", () => {
  // كهرباء 640 من أكتوبر وراتب 3,000. سُدّد من الكهرباء نوفمبر وديسمبر: يبقى أكتوبر 640 والرواتب 9,000.
  let s = run(emptyState(), admin, "expense.save", cost("كهرباء", 640, { startMonth: "2026-10" }));
  s = run(s, admin, "expense.save", cost("راتب السائس", 3000, { expenseCategory: "salary", startMonth: "2026-10" }));
  assert.deepEqual([items(s, staff), payables(s, admin).total], [[["كهرباء", "2026-10", 640], ["كهرباء", "2026-11", 640], ["كهرباء", "2026-12", 640]], 10920]);
  const power = s.expenses.find((e) => e.name === "كهرباء")!.id;
  for (const period of ["2026-11", "2026-12"]) s = run(s, admin, "expense.pay", { amount: 640, paidAt: DAY, period, expectedRemaining: 640 }, power);
  assert.deepEqual([items(s, staff), payables(s, admin).total], [[["كهرباء", "2026-10", 640]], 9640]);
  s = run(s, staff, "expense.pay", { amount: 640, paidAt: DAY, period: "2026-10", expectedRemaining: 640 }, power);
  assert.deepEqual([items(s, staff), payables(s, admin).total], [[], 9000]);
});
test("المربع للملاك وحدهم باسمه الجديد، والضغطة على السطر تفتح ما لم يُسدَّد وحده، وأي تنقل يعيد المصروفات بشهرها", () => {
  assert.equal(ar.ownersOverdue, "مستحقات الملاك المتأخرة");
  const app = readFileSync("src/App.tsx", "utf8");
  assert.match(app, /setIncomeTab\("pending"\);setLateOnly\(true\);go\("income"\);[^\n]*message\("ownersOverdue"\)/);
  assert.match(app, /<UnpaidLink rows=\{unpaid\} admin=\{isAdmin\} onOpen=\{\(\) => \{ go\("expenses"\); setUnpaidOnly\(true\); \}\} \/>/);
  assert.match(app, /const go = \(page: string, fresh = false\) => \{[\s\S]{0,300}setUnpaidOnly\(false\);/);
  assert.match(app, /const showPage = \(page: string\) => \{[^}]*setUnpaidOnly\(false\);/);
  assert.match(app, /\{tab === "expenses" && isStaff && unpaidOnly && followUp && \([\s\S]{0,700}payExpense\(s\.expenses\.find\(\(e\) => e\.id === row\.expenseId\) \|\| \{ id: row\.expenseId, name: row\.name \}, row\.period\)/);
  assert.match(app, /\{tab === "expenses" && isStaff && !\(unpaidOnly && followUp\) && \(/);
});
