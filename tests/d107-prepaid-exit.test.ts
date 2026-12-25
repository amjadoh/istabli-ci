// إسطبلي (D-107، T-101، قرار أمجد ٢١ ديسمبر): خيل طلع وهو دافع الشهر مقدّم: مالك الإسطبل يقرر كل مرة:
// الباقي يصير دفعة مقدّمة للمالك، أو ما يرجع شي والشهر انحسب كامل.
// مثال القرار: دفع إيواء ديسمبر 3,000 مقدّم، والخيل طلع 10 ديسمبر: الباقي تقريباً 2,000
// (1–9 ديسمبر = 9 أيام حسب D-106: 3,000 × 9 ÷ 31 = 870.97، والباقي 2,129.03).
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { horseAccount, accountRevision } from "../functions/src/accounts";
import { prepaidExit, PREPAID_EXIT_CHOOSE, PREPAID_EXIT_ADMIN } from "../functions/src/prepaid-exit";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const staff: Actor = { uid: "st", role: "employee", displayName: "سالم الموظف" };

function paid(policy: string): State {
  let s: State = emptyState();
  s.owners = [{ id: "o", displayName: "ناصر" }];
  s = applyCommand(s, admin, { action: "horse.save", requestId: "d107_h", data: {
    name: "ريح", ownerId: "o", status: "boarding", entryDate: "2026-11-01", dueDate: "2026-11-01", boardingFee: 3000,
    billingPolicy: policy, paymentTiming: "start", feeding: [] } }, "2026-11-01T09:00:00Z");
  s = applyCommand(s, admin, { action: "income.pay", id: s.horses[0].id, requestId: "d107_p1", data: {
    paymentType: "partial", amount: 6000, paidAt: "2026-12-01", method: "cash", periods: [],
    expectedRevision: accountRevision(s, s.horses[0]) } }, "2026-12-01T09:00:00Z");
  return s;
}
const out = (s: State, data: Record<string, unknown>, a = admin) => applyCommand(s, a, { action: "horse.checkout", id: s.horses[0].id, requestId: "d107_out",
  data: { exitDate: "2026-12-10", exitReason: "customer_request", ...data } }, "2026-12-10T09:00:00Z");
const dec = (s: State) => horseAccount(s, s.horses[0], "2026-12-10").items.find((x) => x.cycleKey?.startsWith("2026-12"))!;

for (const policy of ["full_month", "per_day"]) {
  test(`D-107 (${policy}): الخروج بدون اختيار يُرفض، والموظف ما يقرر`, () => {
    const s = paid(policy);
    assert.deepEqual(prepaidExit(s, s.horses[0], "2026-12-10", "2026-12-10"),
      { month: "2026-12", cycleKey: "2026-12-01", paid: 3000, keep: 3000, credit: 870.97, back: 2129.03 });
    assert.throws(() => out(s, {}), new RegExp(PREPAID_EXIT_CHOOSE));
    assert.throws(() => out(s, { prepaidExit: "credit" }, staff), new RegExp(PREPAID_EXIT_ADMIN));
  });
  test(`D-107 (${policy}): «المتبقي دفعة مقدّمة» = ديسمبر 870.97 ودفعة مقدّمة 2,129.03`, () => {
    const s = out(paid(policy), { prepaidExit: "credit" });
    assert.equal(dec(s).amount, 870.97);
    assert.equal(horseAccount(s, s.horses[0], "2026-12-10").credit, 2129.03);
    assert.equal(s.horses[0].prepaidExit.choice, "credit");
  });
  test(`D-107 (${policy}): «ما يرجع شي» = ديسمبر 3,000 كامل وبدون دفعة مقدّمة`, () => {
    const s = out(paid(policy), { prepaidExit: "keep" });
    assert.equal(dec(s).amount, 3000);
    assert.equal(horseAccount(s, s.horses[0], "2026-12-10").credit, 0);
  });
}

test("D-107: خيل شهر خروجه مو مدفوع يطلع بدون سؤال", () => {
  let s: State = emptyState();
  s.owners = [{ id: "o", displayName: "ناصر" }];
  s = applyCommand(s, admin, { action: "horse.save", requestId: "d107_h2", data: {
    name: "ريح", ownerId: "o", status: "boarding", entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: 3000,
    billingPolicy: "per_day", paymentTiming: "start", feeding: [] } }, "2026-12-01T09:00:00Z");
  assert.equal(prepaidExit(s, s.horses[0], "2026-12-10", "2026-12-10"), null);
  const after = out(s, {}, staff);
  assert.equal(dec(after).amount, 870.97);
});
