// إسطبلي (D-027، T-096، قرار أمجد ٢١ ديسمبر): «مالك الخيل تفاصيل كم عليه بدون تكلفة التغذية ... اما الادارة كل التفاصيل».
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emptyState } from "../functions/src/domain";
import { statementRows } from "../src/statement-export";
import { statementExportOwner } from "../src/account-ui";
import { ar } from "../src/i18n/ar";

function stable() {
  const s = emptyState();
  s.horses = [{ id: "h", name: "نجمة", ownerId: "o", status: "boarding", dueDate: "2026-12-01", entryDate: "2026-12-01", boardingFee: 1500,
    paymentTiming: "start", feeding: [] }];
  s.mealTypes = [{ id: "m", itemKind: "feed" }];
  // صرف مسجل على نجمة: علف 300 ومستلزمات 100.
  s.inventoryTransactions = [
    { id: "one", mealTypeId: "m", movementKind: "feeding", feedingDate: "2026-12-01", itemKind: "feed", breakdown: [{ horseId: "h", batchCostCents: 30000 }] },
    { id: "two", mealTypeId: "m", movementKind: "feeding", feedingDate: "2026-12-10", itemKind: "supply", breakdown: [{ horseId: "h", batchCostCents: 10000 }] }];
  return s;
}
const feedRows = (rows: (string | number)[][]) => rows.filter((r) => String(r[1]).startsWith(ar.feedAndSupplies2));

test("D-027: كشف مالك الخيل بدون تكلفة التغذية، وكشف الإدارة فيه سطر «التغذية والمستلزمات» لكل خيل", () => {
  const s = stable();
  const owner = statementRows(s, "o", "2026-12-21", undefined, false);
  const management = statementRows(s, "o", "2026-12-21", undefined, true);
  assert.deepEqual(feedRows(owner), []);
  assert.equal(feedRows(management).length, 1);
  assert.deepEqual(management.slice(0, owner.length), owner, "باقي الكشف نفسه");
  assert.equal(feedRows(management)[0][3], 400);
});

test("D-027: يصدّر مالك الخيل لنفسه ومالك الإسطبل ونائبه والموظف (D-128، P-038)، والتطبيق يرسل «الإدارة» لفريق الإسطبل بس", () => {
  const horse = { id: "h", ownerId: "o" };
  assert.equal(statementExportOwner({ role: "owner", ownerRecordId: "o" }, horse), "o");
  assert.equal(statementExportOwner({ role: "admin" }, horse), "o");
  // D-128 (P-038): كان الموظف لا يصدّر.
  assert.equal(statementExportOwner({ role: "employee" }, horse), "o");
  assert.equal(statementExportOwner({ role: "visitor", uid: "v" }, horse), undefined);
  assert.match(readFileSync("src/App.tsx", "utf8"), /exportStatement\(s,exportOwner,today\(\),format,all \? undefined : accountHorseId,isStaff\)/);
});
