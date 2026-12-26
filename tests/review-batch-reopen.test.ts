// إسطبلي (مراجعة دفعة 21 ديسمبر، D-011): «مالك الإسطبل أو نائبه يقدرون يعدّلون بعد الإقفال». قبل الإصلاح: لما مالك الإسطبل يفتح أكتوبر
// للتصحيح، الموظف يقدر يسجّل مصروف 1,200 بتاريخ أكتوبر ويغيّر أرقام شهر مقفل. بعد الإصلاح: الشهر المفتوح للتصحيح مقفل على الموظف.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";

const admin: Actor = { uid: "admin", role: "admin", displayName: "سعد" };
const staff: Actor = { uid: "st", role: "employee", displayName: "سالم الموظف" };
let seq = 0;
const run = (s: State, a: Actor, action: string, data: Record<string, unknown>, day: string, id?: string) =>
  applyCommand(s, a, { action, id, data, requestId: "rbr_req_" + ++seq }, day + "T09:00:00Z");
const vet = (s: State, a: Actor, day: string, incurredAt: string) => run(s, a, "expense.save", { name: "صيانة مضخة", cost: 1200, frequency: "once",
  allocationScope: "all_active", expenseKind: "operating", chargedTo: "stable", incurredAt }, day);

test("D-011: أكتوبر مفتوح للتصحيح: الموظف ما يسجّل بتاريخه، ومالك الإسطبل يسجّل، والموظف يكمل شغله في نوفمبر", () => {
  let s: State = emptyState();
  s.owners = [{ id: "o", displayName: "فهد" }];
  s = run(s, admin, "horse.save", { name: "نجمة", ownerId: "o", status: "boarding", entryDate: "2026-10-01", dueDate: "2026-10-01",
    boardingFee: 1500, billingPolicy: "full_month", paymentTiming: "start", feeding: [] }, "2026-10-01");
  s = vet(s, admin, "2026-11-02", "2026-11-02");
  s = run(s, admin, "finance.reopen", { month: "2026-10", reason: "فاتورة منسية" }, "2026-11-03");
  assert.throws(() => vet(s, staff, "2026-11-04", "2026-10-20"), /هذا الشهر محفوظ ومقفل/);
  s = vet(s, staff, "2026-11-04", "2026-11-04");
  const oct = s.financialPeriods.find((p) => p.id === "2026-10")!;
  assert.equal(oct.closed, false, "أمر الموظف ما يقفل الشهر اللي فتحه مالك الإسطبل");
  assert.equal(oct.reopened, true);
  s = vet(s, admin, "2026-11-05", "2026-10-20");
  assert.equal(s.expenses.filter((e) => String(e.incurredAt).startsWith("2026-10")).length, 1);
});
