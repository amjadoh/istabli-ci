// إسطبلي (D-017، T-089، قرار أمجد ٢١ ديسمبر): مالك الإسطبل أو نائبه أو الموظف لما يدخل الفاتورة يختار «على المالك» أو «على الإسطبل».
// على المالك = مستحق في كشفه + تكلفة + استرداد بنفس المبلغ (الصافي صفر). على الإسطبل = تكلفة بس.
// مثال القرار: بيطري 300 على المالك = مستحق 300 + تكلفة 300 + استرداد 300.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { horseAccount } from "../functions/src/accounts";
import { financialSummary, monthMovement } from "../functions/src/finance";
import { reportData } from "../src/report-data";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const staff: Actor = { uid: "st", role: "employee", displayName: "سالم الموظف" };

function stable(): State {
  let s: State = emptyState();
  s.owners = [{ id: "o", displayName: "خالد" }];
  s = applyCommand(s, admin, { action: "horse.save", requestId: "d017_h", data: {
    name: "صقر", ownerId: "o", status: "boarding", entryDate: "2026-10-01", dueDate: "2026-10-01", boardingFee: 1500,
    billingPolicy: "full_month", paymentTiming: "end", feeding: [] } }, "2026-10-01T09:00:00Z");
  return s;
}
const vet = (s: State, chargedTo: string, a = staff) => applyCommand(s, a, { action: "expense.save", requestId: "d017_vet_" + chargedTo, data: {
  name: "فاتورة بيطري", cost: 300, frequency: "once", allocationScope: "selected", horseIds: [s.horses[0].id], expenseKind: "operating",
  chargedTo, incurredAt: "2026-10-20" } }, "2026-10-20T09:00:00Z");

test("D-017: بيطري 300 «على المالك» من الموظف: مستحق 300 في الكشف، وفي التقرير تكلفة 300 واسترداد 300 والصافي ما تغيّر", () => {
  const base = stable(), s = vet(base, "owner");
  const item = horseAccount(s, s.horses[0], "2026-10-31").items.find((x) => x.kind === "expense")!;
  assert.deepEqual([item.name, item.amount], ["فاتورة بيطري", 300]);
  const before = monthMovement(base, "2026-10", financialSummary(base, "2026-10", "2026-10-31"));
  const after = monthMovement(s, "2026-10", financialSummary(s, "2026-10", "2026-10-31"));
  assert.equal(after.recoveries, 300);
  assert.equal(after.revenue - before.revenue, 300, "استرداد 300 في الإيرادات");
  assert.equal(after.cost - before.cost, 300, "تكلفة 300");
  assert.equal(after.net, before.net, "صافي الإسطبل صفر من الفاتورة");
  const lines = new Map(reportData(s, "2026-10", undefined, "ar").lines as [string, number | null][]);
  assert.equal(lines.get("مصروفات على المالك"), 300);
});

test("D-017: بيطري 300 «على الإسطبل»: تكلفة بس، وما يطلع في كشف المالك", () => {
  const base = stable(), s = vet(base, "stable");
  assert.equal(horseAccount(s, s.horses[0], "2026-10-31").items.some((x) => x.kind === "expense"), false);
  const before = monthMovement(base, "2026-10", financialSummary(base, "2026-10", "2026-10-31"));
  const after = monthMovement(s, "2026-10", financialSummary(s, "2026-10", "2026-10-31"));
  assert.equal(after.recoveries, 0);
  assert.equal(after.revenue, before.revenue);
  assert.equal(after.cost - before.cost, 300);
});
