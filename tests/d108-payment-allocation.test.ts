// إسطبلي (D-108، T-102، قرار أمجد ٢١ ديسمبر): الدفعة تروح للأقدم أول تلقائي، والموظف يقدر يغيّر التوزيع بيده وقت تسجيل الدفعة.
// مثال القرار: متأخر سبتمبر 1,000 ومستحق أكتوبر 1,500، ودفع 1,200 = سبتمبر ينسدد و200 لأكتوبر.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, PAYMENT_ITEMS_EXCEEDED, PAYMENT_ITEMS_INVALID, type Actor, type State } from "../functions/src/domain";
import { horseAccount, accountRevision, planPayment } from "../functions/src/accounts";
import { serverMessageKey } from "../functions/src/server-messages";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const staff: Actor = { uid: "st", role: "employee", displayName: "سالم الموظف" };
const TODAY = "2026-10-15";
let seq = 0;

function stable(): State {
  let s: State = emptyState();
  s.owners = [{ id: "o", displayName: "فهد" }];
  // إيواء سبتمبر 1,000 وأكتوبر 1,500 (تغيّرت الرسوم من أكتوبر)، أول كل شهر.
  s = applyCommand(s, admin, { action: "horse.save", requestId: "d108_h", data: {
    name: "نجمة", ownerId: "o", status: "boarding", entryDate: "2026-09-01", dueDate: "2026-09-01", boardingFee: 1000,
    billingPolicy: "full_month", paymentTiming: "start", feeding: [] } }, "2026-09-01T09:00:00Z");
  const h = s.horses[0];
  s = applyCommand(s, admin, { action: "horse.save", id: h.id, requestId: "d108_fee", data: {
    name: "نجمة", ownerId: "o", status: "boarding", entryDate: "2026-09-01", dueDate: "2026-09-01", boardingFee: 1500, feeFromMonth: "2026-10",
    billingPolicy: "full_month", paymentTiming: "start", feeding: [] } }, "2026-09-20T09:00:00Z");
  return s;
}
const pay = (s: State, a: Actor, extra: Record<string, unknown>) => applyCommand(s, a, { action: "income.pay", id: s.horses[0].id, requestId: "d108_p" + ++seq,
  data: { paymentType: "partial", amount: 1200, paidAt: TODAY, method: "cash", periods: [], expectedRevision: accountRevision(s, s.horses[0]), ...extra } }, TODAY + "T09:00:00Z");
const remaining = (s: State) => horseAccount(s, s.horses[0], TODAY).items.map((x) => [x.cycleKey?.slice(0, 7), x.amount, x.remaining]);

test("D-108: تلقائي: 1,200 تسدد سبتمبر 1,000 و200 لأكتوبر", () => {
  const s = stable();
  assert.deepEqual(remaining(s), [["2026-09", 1000, 1000], ["2026-10", 1500, 1500]]);
  const after = pay(s, staff, {});
  assert.deepEqual(remaining(after), [["2026-09", 1000, 0], ["2026-10", 1500, 1300]]);
  assert.deepEqual(after.income.at(-1)!.allocations.map((x: any) => x.amount), [1000, 200]);
});

test("D-108: الموظف يغيّر التوزيع بيده: 1,200 كلها لأكتوبر، وسبتمبر يبقى متأخر", () => {
  const s = stable();
  const oct = horseAccount(s, s.horses[0], TODAY).items.find((x) => x.cycleKey?.startsWith("2026-10"))!.id;
  const plan = planPayment(s, s.horses[0], { paymentType: "partial", amount: 1200, paidAt: TODAY, itemIds: [oct] }, TODAY);
  assert.deepEqual(plan.allocations.map((x) => [x.id, x.amount]), [[oct, 1200]]);
  const after = pay(s, staff, { itemIds: [oct] });
  assert.deepEqual(remaining(after), [["2026-09", 1000, 1000], ["2026-10", 1500, 300]]);
  assert.equal(after.income.at(-1)!.manualAllocation, true);
});

test("D-108: التوزيع اليدوي يرفض بند ما عليه متبقٍ أو مبلغ أكبر من البنود المحددة", () => {
  const s = stable();
  const sep = horseAccount(s, s.horses[0], TODAY).items[0].id;
  assert.throws(() => pay(s, staff, { itemIds: [sep] }), new RegExp(PAYMENT_ITEMS_EXCEEDED));
  assert.throws(() => pay(s, staff, { itemIds: ["boarding_2030-01-01"] }), new RegExp(PAYMENT_ITEMS_INVALID));
  assert.throws(() => pay(s, staff, { itemIds: [sep], paymentType: "arrears", periods: ["2026-09"], amount: 500 }), new RegExp(PAYMENT_ITEMS_INVALID));
  assert.ok(serverMessageKey(PAYMENT_ITEMS_EXCEEDED));
  assert.ok(serverMessageKey(PAYMENT_ITEMS_INVALID));
});

// إسطبلي (D-108، دفعة ٢١ ديسمبر): بندين بنفس الموعد: الأقدم إنشاء أول، وبثبات (كان بالمعرّف أبجديًا).
// مثال: إيواء أكتوبر 1,000 وبيطري 300 (انسجل 10 أكتوبر) وحدوة 200 (انسجلت 20 أكتوبر)، كلها موعدها 31 أكتوبر. دفع 1,100 = الإيواء ثم 100 للبيطري.
test("D-108: بندين بنفس الموعد: الأقدم إنشاء أول (البيطري قبل الحدوة)، والترتيب ثابت", () => {
  let s: State = emptyState();
  s.owners = [{ id: "o", displayName: "فهد" }];
  s = applyCommand(s, admin, { action: "horse.save", requestId: "d108_tie_h", data: { name: "برق", ownerId: "o", status: "boarding",
    entryDate: "2026-10-01", dueDate: "2026-10-01", boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "end", feeding: [] } }, "2026-10-01T09:00:00Z");
  const expense = (s: State, id: string, name: string, cost: number, day: string) => applyCommand(s, admin, { action: "expense.save", requestId: id, data: {
    name, cost, frequency: "once", allocationScope: "selected", horseIds: [s.horses[0].id], expenseKind: "operating", chargedTo: "owner", incurredAt: day } }, day + "T09:00:00Z");
  // المعرّف الأبجدي عكس وقت الإنشاء عمدًا: «z» انسجل أول.
  s = expense(s, "d108_z_vet", "بيطري", 300, "2026-10-10");
  s = expense(s, "d108_a_shoe", "حدوة", 200, "2026-10-20");
  const order = () => horseAccount(s, s.horses[0], "2026-11-05").items.map((x) => [x.name, x.dueDate]);
  assert.deepEqual(order(), [["إيواء 2026-10", "2026-10-31"], ["بيطري", "2026-10-31"], ["حدوة", "2026-10-31"], ["إيواء 2026-11", "2026-11-30"]]);
  assert.deepEqual(order(), order(), "نفس الترتيب كل مرة");
  const plan = planPayment(s, s.horses[0], { paymentType: "partial", amount: 1100, paidAt: "2026-11-05" }, "2026-11-05");
  assert.deepEqual(plan.allocations.map((x) => [x.name, x.amount]), [["إيواء 2026-10", 1000], ["بيطري", 100]]);
});
