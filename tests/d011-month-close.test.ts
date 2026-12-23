// إسطبلي (D-011، T-087، قرار أمجد ٢١ ديسمبر): الشهر يتقفل لحاله في نهايته. مالك الإسطبل أو نائبه يقدرون يعدّلون بعد الإقفال لو انحسب شي غلط،
// والتعديل ينسجل. وحفظ التقرير في نص الشهر ما يقفله ولا يخلي الإقفال التلقائي يتخطاه (T-030).
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, MONTH_EDIT_ADMIN, MONTH_NOT_REOPENED, MONTHLY_SCHEDULER, type Actor, type State } from "../functions/src/domain";
import { financialSummary } from "../functions/src/finance";
import { serverMessageKey } from "../functions/src/server-messages";

const admin: Actor = { uid: "admin", role: "admin", displayName: "سعد" };
const staff: Actor = { uid: "st", role: "employee", displayName: "سالم الموظف" };
const scheduler: Actor = { uid: MONTHLY_SCHEDULER, role: "admin", displayName: "إغلاق الشهر" };
let seq = 0;
const run = (s: State, a: Actor, action: string, data: Record<string, unknown>, day: string, id?: string) =>
  applyCommand(s, a, { action, id, data, requestId: "d011_" + ++seq }, day + "T09:00:00Z");

function october(): State {
  let s: State = emptyState();
  s.owners = [{ id: "o", displayName: "فهد" }];
  s = run(s, admin, "horse.save", { name: "نجمة", ownerId: "o", status: "boarding", entryDate: "2026-10-01", dueDate: "2026-10-01",
    boardingFee: 1500, billingPolicy: "full_month", paymentTiming: "start", feeding: [] }, "2026-10-01");
  return s;
}
const vet = (s: State, a: Actor, day: string, incurredAt: string) => run(s, a, "expense.save", { name: "صيانة مضخة", cost: 1200, frequency: "once",
  allocationScope: "all_active", expenseKind: "operating", chargedTo: "stable", incurredAt }, day);
const period = (s: State, m: string) => s.financialPeriods.find((p) => p.id === m)!;

test("D-011: أكتوبر يتقفل لحاله أول نوفمبر، والمصروف بتاريخه بعدها يُرفض برسالة", () => {
  const s = vet(october(), admin, "2026-11-02", "2026-11-02");
  assert.equal(period(s, "2026-10").closed, true);
  assert.throws(() => vet(s, admin, "2026-11-03", "2026-10-20"), /هذا الشهر محفوظ ومقفل/);
});

test("D-011: مالك الإسطبل يفتح أكتوبر بسبب، يصحح، ويقفله، والسجل فيه الاثنين بالأرقام", () => {
  let s = vet(october(), admin, "2026-11-02", "2026-11-02");
  const before = period(s, "2026-10").summary.total;
  assert.throws(() => run(s, staff, "finance.reopen", { month: "2026-10", reason: "فاتورة منسية" }, "2026-11-03"), /لمالك الإسطبل فقط/);
  s = run(s, admin, "finance.reopen", { month: "2026-10", reason: "فاتورة منسية" }, "2026-11-03");
  assert.equal(period(s, "2026-10").closed, false);
  // يبقى مفتوح مع الأوامر التالية (الإقفال التلقائي ما يرجّعه لحاله).
  s = vet(s, admin, "2026-11-04", "2026-10-20");
  assert.equal(period(s, "2026-10").closed, false);
  s = run(s, admin, "finance.reclose", { month: "2026-10" }, "2026-11-04");
  const p = period(s, "2026-10");
  assert.equal(p.closed, true);
  assert.equal(p.summary.total - before, 1200, "الإقفال الجديد فيه الفاتورة");
  assert.equal(financialSummary(s, "2026-10").total, p.summary.total);
  assert.deepEqual(p.edits.map((e: any) => [e.kind, e.byName, e.reason ?? null]), [["reopen", "سعد", "فاتورة منسية"], ["reclose", "سعد", null]]);
  assert.equal(p.edits[1].after.total - p.edits[1].before.total, 1200);
  assert.throws(() => run(s, admin, "finance.reclose", { month: "2026-10" }, "2026-11-05"), new RegExp(MONTH_NOT_REOPENED));
  assert.ok(serverMessageKey(MONTH_EDIT_ADMIN) && serverMessageKey(MONTH_NOT_REOPENED));
});

test("D-011 وT-030: تقرير انحفظ في نص الشهر نسخة مؤقتة، والإقفال التلقائي يحفظ النهائية مكانها", () => {
  let s = run(october(), admin, "finance.snapshot", { month: "2026-10" }, "2026-10-15");
  assert.equal(s.financialReports[0].interim, true);
  assert.equal(period(s, "2026-10").closed, false, "الحفظ ما يقفل الشهر");
  s = vet(s, admin, "2026-10-20", "2026-10-20");
  assert.throws(() => run(s, admin, "finance.snapshot", { month: "2026-10" }, "2026-10-21"), /يوجد تقرير محفوظ لهذا الشهر/);
  s = run(s, scheduler, "finance.snapshot", { month: "2026-10" }, "2026-11-01");
  const r = s.financialReports.find((x) => x.id === "2026-10")!;
  assert.equal(r.interim, undefined);
  assert.equal(r.previousVersions.length, 1);
  assert.equal(r.summary.total - r.previousVersions[0].summary.total, 1200, "النهائية فيها مصروف 20 أكتوبر");
  // والنهائية ما ينحفظ مكانها مرة ثانية.
  assert.throws(() => run(s, scheduler, "finance.snapshot", { month: "2026-10" }, "2026-11-02"), /يوجد تقرير محفوظ لهذا الشهر/);
});
