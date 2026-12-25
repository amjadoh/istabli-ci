// إسطبلي (D-007، T-105، قرار أمجد ٢١ ديسمبر): «رصيد سابق» يطلع «متأخر» أول ما تدخل البيانات، وما ينحسب إيراد أي شهر.
// وسداده يطلع «مقبوض» عادي بدون ما يرفع إيراد الشهر.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { horseAccount, accountRevision } from "../functions/src/accounts";
import { financialSummary, horseFinance, monthMovement } from "../functions/src/finance";
import { incomeStatement, ownerReceivablesToDate } from "../functions/src/home-summary";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };

function stable(): State {
  let s: State = emptyState();
  s.owners = [{ id: "o", displayName: "فهد" }];
  // نجمة: دخلت 2025، والاحتساب من أكتوبر 2026، وعليها 3,000 من قبل التطبيق.
  s = applyCommand(s, admin, { action: "horse.save", requestId: "d007_h", data: {
    name: "نجمة", ownerId: "o", status: "boarding", entryDate: "2025-03-01", dueDate: "2026-10-01", boardingFee: 1500,
    billingPolicy: "full_month", paymentTiming: "start", feeding: [], openingAmount: 3000 } }, "2026-10-01T09:00:00Z");
  return s;
}

test("D-007: «رصيد سابق» 3,000 يطلع متأخر من أول يوم، وإيراد كل شهر = الإيواء بس", () => {
  const s = stable(), h = s.horses[0];
  const a = horseAccount(s, h, "2026-10-01");
  assert.equal(a.arrears, 3000, "يطلع متأخر أول ما تدخل البيانات");
  assert.equal(ownerReceivablesToDate(s, "2026-10-01").priorArrears, 3000);
  for (const m of ["2026-08", "2026-09"]) {
    assert.equal(financialSummary(s, m, "2026-10-01").revenue, 0, m);
    assert.equal(horseFinance(s, h, m).revenue, 0, m);
  }
  assert.equal(financialSummary(s, "2026-10", "2026-10-01").revenue, 1500);
  assert.equal(incomeStatement(s, "2020-01", "2026-10").revenue, 1500);
});

test("D-007: سداد «رصيد سابق» 1,000 مقبوض في شهره وما يرفع إيراد الشهر", () => {
  let s = stable();
  const before = financialSummary(s, "2026-10", "2026-10-20");
  s = applyCommand(s, admin, { action: "income.pay", id: s.horses[0].id, requestId: "d007_pay", data: {
    paymentType: "arrears", periods: ["2026-09"], amount: 1000, paidAt: "2026-10-20", method: "bank",
    expectedRevision: accountRevision(s, s.horses[0]) } }, "2026-10-20T09:00:00Z");
  const after = financialSummary(s, "2026-10", "2026-10-20");
  assert.equal(after.revenue, before.revenue, "الإيراد ما تغيّر");
  assert.equal(monthMovement(s, "2026-10", after).revenue, monthMovement(s, "2026-10", before).revenue);
  assert.equal(after.collected - before.collected, 1000, "المقبوض زاد 1,000");
  const opening = horseAccount(s, s.horses[0], "2026-10-20").items.find((x) => x.kind === "opening")!;
  assert.deepEqual([opening.paid, opening.remaining], [1000, 2000]);
});
