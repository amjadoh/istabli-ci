import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor } from "../functions/src/domain";
import { accountRevision } from "../functions/src/accounts";
import { incomeStatement, ownerReceivablesToDate } from "../functions/src/home-summary";
const admin: Actor = { uid: "admin", role: "admin", displayName: "مدير" };
function seed() {
  const s = emptyState();
  s.owners = [{ id: "o", displayName: "مالك" }];
  s.horses = [{ id: "h", name: "خيل", ownerId: "o", ownerName: "مالك", status: "boarding", entryDate: "2026-08-01", dueDate: "2026-08-27", boardingFee: 700, feeding: [] }];
  s.expenses = [{ id: "salary", name: "راتب", cost: 1000, frequency: "monthly", startMonth: "2026-08", expenseKind: "operating", expenseCategory: "salary", allocationScope: "all_active", chargedTo: "stable" }];
  return s;
}
test("owner receivables to date include every past month and split what is not due yet", () => {
  let s = seed();
  s = applyCommand(s, admin, { action: "income.pay", id: "h", requestId: "home_summary_receipt_1", data: { paymentType: "arrears", periods: ["2026-08"], paidAt: "2026-09-05", amount: 700, method: "bank", expectedRevision: accountRevision(s, s.horses[0]) } }, "2026-09-05T10:00:00Z");
  // On 6 November: August, September, October are due (end of month); November is not yet due.
  const r = ownerReceivablesToDate(s, "2026-11-06");
  assert.deepEqual([r.due, r.collected, r.outstanding, r.priorArrears, r.upcoming], [2100, 700, 1400, 1400, 700]);
  assert.equal(r.rate, 33.3);
});
test("income statement sums revenue less every cost over the chosen months and orders a reversed range", () => {
  const s = seed();
  const a = incomeStatement(s, "2026-08", "2026-10");
  assert.equal(a.months, 3);
  assert.equal(a.revenue, 2100);
  assert.equal(a.operating, 3000);
  assert.equal(a.net, -900);
  assert.deepEqual(incomeStatement(s, "2026-10", "2026-08"), a);
  assert.throws(() => incomeStatement(s, "2026-13", "2026-08"));
});
