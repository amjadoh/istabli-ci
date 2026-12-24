// إسطبلي (D-110، T-103، قرار أمجد ٢١ ديسمبر): إيراد الزائر ينحسب في شهر الموعد، عشان لو ما جا ينلغي.
// والدفعات نقد بتاريخها في «دفعات الزوار» و«الدفعات المستلمة».
import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, type State } from "../functions/src/domain";
import { visitorCash, visitorRevenue } from "../functions/src/receipt-cash";
import { financialSummary, monthMovement } from "../functions/src/finance";
import { incomeStatement } from "../functions/src/home-summary";
import { reportData } from "../src/report-data";

function stable(): State {
  const s = emptyState();
  s.visitorAccounts = [{ id: "v1", charges: [
    // ركوب خيل حضر 31 أكتوبر ودفع 2 نوفمبر.
    { id: "session_b1", kind: "session", date: "2026-10-31", amount: 250 },
    // عدم حضور 5 ديسمبر (125) وانلغت رسومه 6 ديسمبر والشهر مفتوح: ما ينحسب إيراد.
    { id: "no_show_b2", kind: "no_show", date: "2026-12-05", amount: 125, void: true, feeWaived: true },
    // إلغاء متأخر 14 نوفمبر (125) ودفعه 16 نوفمبر.
    { id: "late_cancel_b3", kind: "late_cancel", date: "2026-11-14", amount: 125 },
  ], payments: [
    { id: "p1", paidAt: "2026-11-02", amount: 250, method: "cash" },
    { id: "p2", paidAt: "2026-11-16", amount: 125, method: "transfer" },
  ] }];
  return s;
}

test("D-110: حضر 31 أكتوبر ودفع 2 نوفمبر = إيراد أكتوبر، ونقد نوفمبر", () => {
  const s = stable();
  assert.equal(visitorRevenue(s, "2026-10"), 250);
  assert.equal(visitorRevenue(s, "2026-11"), 125);
  assert.equal(visitorRevenue(s, "2026-12"), 0, "رسوم انلغت ما تنحسب");
  assert.equal(visitorCash(s, "2026-10"), 0);
  assert.equal(visitorCash(s, "2026-11"), 375);
  assert.equal(monthMovement(s, "2026-10").visitors, 250);
  assert.equal(monthMovement(s, "2026-11").visitorCash, 375);
  assert.equal(incomeStatement(s, "2026-10", "2026-10").revenue, 250);
  assert.equal(incomeStatement(s, "2026-11", "2026-11").revenue, 125);
  assert.equal(financialSummary(s, "2026-10", "2026-12-31").visitors, 250);
});

test("D-110: التقرير يعرض إيراد الزوار تحت الإيرادات، ودفعاتهم في النقد", () => {
  const s = stable();
  const lines = new Map(reportData(s, "2026-11", undefined, "ar").lines as [string, number | null][]);
  assert.equal(lines.get("الزوار"), 125);
  assert.equal(lines.get("دفعات الزوار"), 375);
  assert.equal(lines.get("الدفعات المستلمة"), 375);
});

test("D-110: رسوم زائر انلغت بعد إقفال شهرها تنطرح في شهر الإلغاء", () => {
  const s = stable();
  s.visitorAccounts[0].charges.push({ id: "no_show_b4", kind: "no_show", date: "2026-10-20", amount: 125, void: true, reversalDate: "2026-11-03" });
  assert.equal(visitorRevenue(s, "2026-10"), 375);
  assert.equal(visitorRevenue(s, "2026-11"), 0);
});
