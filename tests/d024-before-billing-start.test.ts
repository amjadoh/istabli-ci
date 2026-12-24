// إسطبلي (D-024، T-093، قرار أمجد ٢١ ديسمبر): أيام الإيواء قبل «بداية احتساب رسوم الإيواء» مجانية:
// ما تنحسب على المالك ولا تطلع إيراد. مثال القرار: خيل دخل 10 سبتمبر والإسطبل يحسب من أكتوبر = أيام سبتمبر ما تنحسب.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { horseAccount } from "../functions/src/accounts";
import { horseFinance, financialSummary } from "../functions/src/finance";
import { incomeStatement, ownerReceivablesToDate } from "../functions/src/home-summary";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };

for (const policy of ["per_day", "full_month"]) for (const timing of ["start", "end"]) {
  test(`D-024: دخل 10 سبتمبر والاحتساب من أكتوبر (${policy}، ${timing}): سبتمبر صفر على المالك وصفر إيراد`, () => {
    let s: State = emptyState();
    s.owners = [{ id: "o", displayName: "خالد" }];
    s = applyCommand(s, admin, { action: "horse.save", requestId: "d024_h", data: {
      name: "صقر", ownerId: "o", status: "boarding", entryDate: "2026-09-10", dueDate: "2026-10-01", boardingFee: 1500,
      billingPolicy: policy, paymentTiming: timing, feeding: [] } }, "2026-10-01T09:00:00Z");
    const h = s.horses[0];
    const items = horseAccount(s, h, "2026-10-31").items;
    assert.deepEqual(items.map((x) => [x.kind, x.cycleKey?.slice(0, 7), x.amount]), [["boarding", "2026-10", 1500]]);
    assert.equal(horseFinance(s, h, "2026-09").revenue, 0);
    assert.equal(financialSummary(s, "2026-09", "2026-10-31").revenue, 0);
    assert.equal(incomeStatement(s, "2026-09", "2026-10").revenue, 1500);
    assert.equal(horseFinance(s, h, "2026-10").revenue, 1500);
    assert.equal(ownerReceivablesToDate(s, "2026-10-31").due, 1500);
  });
}
