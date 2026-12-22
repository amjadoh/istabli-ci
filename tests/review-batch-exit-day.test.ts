// إسطبلي (مراجعة دفعة 21 ديسمبر، D-106): خيل طلع أول يوم في الشهر ما له ولا يوم إقامة في ذاك الشهر.
// قبل الإصلاح: لو انسجلت أي دفعة قبل الخروج (تجمّد دورات الكشف لين آخر الشهر)، دورة الشهر المجمّدة «الشهر كاملًا» تبقى 3,000 على المالك
// بصفر أيام، وبدون الدفعة ما ينحسب شي. نفس الخيل ونفس التواريخ لازم يطلع نفس المبلغ.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { horseAccount, accountRevision } from "../functions/src/accounts";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
function horse(): State {
  let s: State = emptyState();
  s.owners = [{ id: "o", displayName: "ناصر" }];
  return applyCommand(s, admin, { action: "horse.save", requestId: "rbx_horse", data: {
    name: "ريح", ownerId: "o", status: "boarding", entryDate: "2026-10-01", dueDate: "2026-10-01", boardingFee: 3000,
    billingPolicy: "full_month", paymentTiming: "start", feeding: [] } }, "2026-10-01T09:00:00Z");
}
const checkout = (s: State) => applyCommand(s, admin, { action: "horse.checkout", id: s.horses[0].id, requestId: "rbx_out",
  data: { exitDate: "2026-11-01", exitReason: "customer_request" } }, "2026-11-01T09:00:00Z");
const nov = (s: State) => horseAccount(s, s.horses[0], "2026-11-30").items.find((x) => x.kind === "boarding" && String(x.cycleKey).startsWith("2026-11"));

test("D-106: طلع 1 نوفمبر بدون دفعة = ما عليه نوفمبر", () => {
  const s = checkout(horse());
  assert.equal(Number(nov(s)?.amount || 0), 0);
  assert.equal(horseAccount(s, s.horses[0], "2026-11-30").outstanding, 3000);
});

test("D-106: طلع 1 نوفمبر بعد ما سدد أكتوبر يوم 1 نوفمبر = برضو ما عليه نوفمبر (صفر أيام)", () => {
  let s = horse();
  s = applyCommand(s, admin, { action: "income.pay", id: s.horses[0].id, requestId: "rbx_pay", data: {
    paymentType: "partial", amount: 3000, paidAt: "2026-11-01", method: "cash", periods: [],
    expectedRevision: accountRevision(s, s.horses[0]) } }, "2026-11-01T08:00:00Z");
  s = checkout(s);
  assert.equal(Number(nov(s)?.amount || 0), 0);
  assert.equal(horseAccount(s, s.horses[0], "2026-11-30").outstanding, 0);
});

for (const [choice, novAmount, credit] of [["keep", 3000, 0], ["credit", 0, 3000]] as const) {
  test(`D-107 مع D-106: دافع نوفمبر مقدّم وطلع 1 نوفمبر، اختيار «${choice}» = نوفمبر ${novAmount} ودفعة مقدّمة ${credit}`, () => {
    let s = horse();
    s = applyCommand(s, admin, { action: "income.pay", id: s.horses[0].id, requestId: "rbx_pay2", data: {
      paymentType: "partial", amount: 6000, paidAt: "2026-11-01", method: "cash", periods: [],
      expectedRevision: accountRevision(s, s.horses[0]) } }, "2026-11-01T08:00:00Z");
    assert.throws(() => checkout(s), /اختر/);
    s = applyCommand(s, admin, { action: "horse.checkout", id: s.horses[0].id, requestId: "rbx_out2",
      data: { exitDate: "2026-11-01", exitReason: "customer_request", prepaidExit: choice } }, "2026-11-01T09:00:00Z");
    assert.equal(Number(nov(s)?.amount || 0), novAmount);
    assert.equal(horseAccount(s, s.horses[0], "2026-11-30").credit, credit);
    assert.equal(horseAccount(s, s.horses[0], "2026-11-30").outstanding, 0);
  });
}
