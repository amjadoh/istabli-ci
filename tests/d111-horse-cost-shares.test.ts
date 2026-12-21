// إسطبلي (D-111، T-104، قرار أمجد ٢١ ديسمبر): الرواتب ومصروفات التشغيل تتوزع بالتساوي على خيول الإسطبل في تكلفة كل خيل.
// مثال القرار: رواتب 6,000 وتشغيل 1,200 بالشهر و6 خيول = 1,200 لكل خيل.
import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, type Row, type State } from "../functions/src/domain";
import { horseCost } from "../functions/src/estimates";
import { horseFinance } from "../functions/src/finance";

function stable(horses = 6): State {
  const s = emptyState();
  s.owners = [{ id: "o", displayName: "خالد" }];
  s.horses = Array.from({ length: horses }, (_, i) => ({ id: "h" + i, name: "خيل " + i, ownerId: i < 5 ? "o" : "", status: i < 5 ? "boarding" : "private",
    entryDate: "2026-09-01", dueDate: "2026-10-01", boardingFee: 1500, billingPolicy: "full_month", paymentTiming: "start", feeding: [] } as Row));
  s.expenses = [
    { id: "salary", name: "رواتب", cost: 6000, frequency: "monthly", startMonth: "2026-10", expenseKind: "operating", expenseCategory: "salary", allocationScope: "all_active", chargedTo: "stable" },
    { id: "power", name: "كهرباء وماء", cost: 1200, frequency: "monthly", startMonth: "2026-10", expenseKind: "operating", expenseCategory: "other", allocationScope: "all_active", chargedTo: "stable" },
  ];
  return s;
}

test("D-111: رواتب 6,000 وتشغيل 1,200 على 6 خيول = 1,200 لكل خيل (ومنها خيل ملك الإسطبل)", () => {
  const s = stable();
  for (const h of s.horses) {
    const c = horseCost(s, h, "2026-10", "2026-10-31");
    assert.equal(c.other, 1200, h.id);
    assert.deepEqual(c.expenseItems.map((x) => [x.name, x.amount]), [["رواتب", 1000], ["كهرباء وماء", 200]]);
    assert.equal(horseFinance(s, h, "2026-10").other, 1200);
  }
});

test("D-111: القسمة بالهللة ما تضيّع شي: 1,000 على 3 خيول = 333.34 + 333.33 + 333.33", () => {
  const s = stable(3);
  s.expenses = [{ ...s.expenses[0], cost: 1000 }];
  const parts = s.horses.map((h) => horseCost(s, h, "2026-10", "2026-10-31").other);
  assert.equal(Math.round(parts.reduce((n, x) => n + x, 0) * 100), 100000);
  assert.deepEqual([...parts].sort(), [333.33, 333.33, 333.34]);
});
