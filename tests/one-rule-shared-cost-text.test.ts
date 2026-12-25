// إسطبلي (D-134، البند 13، وD-115): سطر المصروف المشترك يقول كما يُحسب: على خيل الشهر بحسب أيام الوجود. كان «÷ خيلين» لـ1,000 موزعة 673.91 و326.09.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { expenseShares } from "../functions/src/estimates";
import { presentDays } from "../functions/src/month-state";
import { translate } from "../src/i18n";

const DEC = "2026-12", admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
test("البند 13: 1,000 على خيل 31 يومًا وخيل 15 يومًا: 673.91 و326.09، والنص بحسب الأيام بالعربي والإنجليزي", () => {
  let s = { ...emptyState(), owners: [{ id: "fahd", displayName: "فهد" }] } as State;
  for (const [name, entryDate] of [["برق", "2026-12-01"], ["ريح", "2026-12-17"]]) s = applyCommand(s, admin, { action: "horse.save", requestId: "horse_" + entryDate, data: { name, ownerId: "fahd", status: "boarding", entryDate, dueDate: entryDate,
    boardingFee: 3000, billingPolicy: "full_month", paymentTiming: "start", feeding: [] } }, entryDate + "T06:00:00Z");
  s = applyCommand(s, admin, { action: "expense.save", requestId: "one_power", data: { name: "كهرباء", cost: 1000, frequency: "once", expenseKind: "operating", expenseCategory: "other", chargedTo: "stable", allocationScope: "all_active", horseIds: [], incurredAt: "2026-12-20" } }, "2026-12-20T09:00:00Z");
  assert.deepEqual([s.horses.map((h) => presentDays(h, DEC)), Object.values(expenseShares(s, s.expenses[0], DEC))], [[31, 15], [673.91, 326.09]]);
  const count = s.horses.filter((h) => presentDays(h, DEC) > 0).length;
  assert.equal(translate("ar", "AppText9", { value1: count }), "على خيلين بحسب أيام الوجود");
  assert.deepEqual([1, count].map((value1) => translate("en", "AppText9", { value1 })), ["across 1 horse by days present", "across 2 horses by days present"]);
});
