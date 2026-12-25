// إسطبلي (D-027، T-096، قرار أمجد ٢١ ديسمبر): «مالك الخيل تفاصيل كم عليه بدون تكلفة التغذية ... اما الادارة كل التفاصيل».
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emptyState } from "../functions/src/domain";
import { feedCostRows, statementRows } from "../src/statement-export";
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

// إسطبلي (D-131، حكم محمد على س-14 في الجولة السادسة): كشف مالك الخيل واحد لمن يصدّره، وتكلفة التغذية في ملف مستقل للإسطبل. كان كشف الإدارة نفسه يضم سطرها،
// ولو أُرسل إلى مالك الخيل رآها (D-015).
test("D-027: كشف مالك الخيل بلا تكلفة التغذية لمن يصدّره، وتفاصيل الإدارة في ملف الإسطبل وحده", () => {
  const s = stable();
  assert.deepEqual(feedRows(statementRows(s, "o", "2026-12-21")), []);
  const stableOnly = feedCostRows(s, "o", "2026-12-21");
  assert.deepEqual([stableOnly.length, feedRows(stableOnly).length, stableOnly[0][3]], [1, 1, 400]);
});

test("D-027: يصدّر مالك الخيل لنفسه ومالك الإسطبل ونائبه والموظف (D-128، P-038)، وملف تكلفة التغذية لفريق الإسطبل بس", () => {
  const horse = { id: "h", ownerId: "o" };
  assert.equal(statementExportOwner({ role: "owner", ownerRecordId: "o" }, horse), "o");
  assert.equal(statementExportOwner({ role: "admin" }, horse), "o");
  // D-128 (P-038): كان الموظف لا يصدّر.
  assert.equal(statementExportOwner({ role: "employee" }, horse), "o");
  assert.equal(statementExportOwner({ role: "visitor", uid: "v" }, horse), undefined);
  assert.match(readFileSync("src/App.tsx", "utf8"), /exportStatement\(s,exportOwner,today\(\),format,all \? undefined : accountHorseId,internal,card\?\.logo\)/);
  assert.match(readFileSync("src/App.tsx", "utf8"), /stableExport=\{isStaff\}/);
});
