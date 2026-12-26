// إسطبلي (D-129، بطلب أمجد ٢٢ ديسمبر: «عدله»): شهر أُقفل والخيل باسم فهد، ثم انتقل لسعد، ثم فُتح الشهر وأُقفل من جديد:
// المتبقي في تقريره باسم فهد صاحب الخيل في ذلك الشهر، لا سعد. باليد: إيواء نوفمبر 3,000، دفع فهد 1,000 = باقي 2,000.
import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, type Actor, type State } from "../functions/src/domain";
import { applyNow as applyCommand } from "./ownership";
import { accountRevision } from "../functions/src/accounts";
import { financialSummary, horseFinance } from "../functions/src/finance";
import { horseSheet } from "../src/export-horses";
import { reportData } from "../src/report-data";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
let seq = 0;
const run = (s: State, action: string, data: any, day: string, id?: string) => applyCommand(s, admin, { action, ...(id ? { id } : {}), requestId: "rco_" + String(++seq).padStart(5, "0"), data }, day + "T09:00:00Z");
const horse = (s: State) => s.horses.find((h) => h.id === "nov_horse")!;
const pay = (s: State, amount: number, day: string, paidAt = day) => run(s, "income.pay", { paymentType: "partial", periods: [], amount, paidAt, method: "cash", expectedRevision: accountRevision(s, horse(s)) }, day, "nov_horse");
const move = (s: State, ownerId: string, choice: string, day: string) => { const h = horse(s); return run(s, "horse.save", { name: h.name, ownerId, status: h.status, entryDate: h.entryDate, dueDate: h.dueDate,
  boardingFee: h.boardingFee, billingPolicy: h.billingPolicy, paymentTiming: h.paymentTiming, feeding: [], ownerTransfer: choice }, day, "nov_horse"); };
function november(paid = 0): State {
  let s: State = { ...emptyState(), owners: [{ id: "fahd", displayName: "فهد" }, { id: "saad", displayName: "سعد" }, { id: "nasser", displayName: "ناصر" }] as any };
  s = applyCommand(s, admin, { action: "horse.save", requestId: "nov_horse", data: { name: "وسام", ownerId: "fahd", status: "boarding", entryDate: "2026-11-01", dueDate: "2026-11-01", boardingFee: 3000, billingPolicy: "full_month", paymentTiming: "start", feeding: [] } }, "2026-11-01T06:00:00Z");
  if (paid) s = pay(s, paid, "2026-11-05");
  return run(s, "expense.save", { name: "كهرباء", cost: 100, frequency: "once", allocationScope: "all_active", expenseKind: "operating", expenseCategory: "other", chargedTo: "stable", incurredAt: "2026-12-01" }, "2026-12-01");
}
const reopen = (s: State, day: string) => run(s, "finance.reopen", { month: "2026-11", reason: "تصحيح مصروف" }, day);
const reclose = (s: State, day: string) => run(s, "finance.reclose", { month: "2026-11" }, day);
const row = (s: State) => { const h = financialSummary(s, "2026-11").horses.find((x) => x.id === "nov_horse")!; return [h.ownerId, h.ownerName, h.outstanding, h.previousOwners?.length || 0]; };
const sheet = (s: State) => { const closed = s.financialPeriods.find((p) => p.id === "2026-11" && p.closed), view = closed ? { ...s, ...closed.basis } as State : s;
  const [headers, rows] = horseSheet(view, "2026-11"), at = headers.findIndex((x) => x.startsWith("المتبقي")); return rows.map((r) => [r[1], r[at]]); };

for (const choice of ["move", "keep"]) for (const [paid, left] of [[0, 3000], [1000, 2000]] as const)
  test(`إعادة إقفال نوفمبر بعد نقل ديسمبر (${choice}، مدفوع ${paid}): ${left} باسم فهد`, () => {
    let s = november(paid);
    assert.deepEqual(row(s), ["fahd", "فهد", left, 0], "الإقفال الأول");
    s = reopen(move(s, "saad", choice, "2026-12-10"), "2026-12-12");
    assert.deepEqual(row(s), ["fahd", "فهد", left, 0], "وهو مفتوح للتعديل");
    assert.deepEqual([horseFinance(s, horse(s), "2026-11").ownerName, sheet(s)], ["فهد", [["فهد", left]]]);
    s = reclose(s, "2026-12-13");
    assert.deepEqual([row(s), financialSummary(s, "2026-11").outstanding, sheet(s)], [["fahd", "فهد", left, 0], left, [["فهد", left]]], "بعد إعادة الإقفال");
    // مرة ثانية، وبعد نقل ثانٍ لناصر: يبقى باسم فهد.
    s = reclose(reopen(move(s, "nasser", "keep", "2026-12-20"), "2026-12-21"), "2026-12-22");
    assert.deepEqual([row(s), sheet(s)], [["fahd", "فهد", left, 0], [["فهد", left]]], "إعادة ثانية");
    assert.equal(horse(s).ownerId, "nasser", "مالك الخيل الحالي لا يتغير");
    assert.equal(new Map(reportData(s, "2026-11").lines).get("وسام · المتبقي"), left);
  });
test("دفعة بتاريخ نوفمبر سُجّلت بعد النقل باسم سعد تُنقص متبقي نوفمبر، والتقرير باسم فهد", () => {
  let s = reopen(move(november(), "saad", "move", "2026-12-10"), "2026-12-12");
  s = reclose(pay(s, 500, "2026-12-12", "2026-11-28"), "2026-12-13");
  assert.deepEqual(row(s), ["fahd", "فهد", 2500, 0]);
});
test("نقل داخل الشهر نفسه: تقريره باسم سعد وحصة فهد باسمه كما كان قبل إعادة الإقفال", () => {
  let s = move(november(1000), "saad", "keep", "2026-12-10");
  s = run(s, "expense.save", { name: "ماء", cost: 50, frequency: "once", allocationScope: "all_active", expenseKind: "operating", expenseCategory: "other", chargedTo: "stable", incurredAt: "2027-01-01" }, "2027-01-01");
  const of = (x: State) => { const h = financialSummary(x, "2026-12").horses[0]; return [h.ownerName, h.outstanding, h.previousOwners]; };
  const first = of(s);
  assert.equal(first[0], "سعد");
  s = run(s, "finance.reopen", { month: "2026-12", reason: "تصحيح" }, "2027-01-05");
  assert.deepEqual(of(s), first);
  assert.deepEqual(of(run(s, "finance.reclose", { month: "2026-12" }, "2027-01-06")), first);
});
