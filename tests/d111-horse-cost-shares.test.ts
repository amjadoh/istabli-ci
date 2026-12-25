// إسطبلي (D-111، T-104، قرار أمجد ٢١ ديسمبر): الرواتب ومصروفات التشغيل تتوزع بالتساوي على خيول الإسطبل في تكلفة كل خيل.
// مثال القرار: رواتب 6,000 وتشغيل 1,200 بالشهر و6 خيول = 1,200 لكل خيل.
import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, type Row, type State } from "../functions/src/domain";
import { horseCost, weightedShares } from "../functions/src/estimates";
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

test("G-04: التكلفة المشتركة بأيام الوجود: خيل دخل 17 أكتوبر (15 يوم) مع خيل كامل الشهر (31 يوم)، 1,000 = 673.91 + 326.09", () => {
  const s = stable(2);
  s.expenses = [{ ...s.expenses[0], cost: 1000 }];
  s.horses[1].entryDate = "2026-10-17";
  const parts = s.horses.map((h) => horseCost(s, h, "2026-10", "2026-10-31").other);
  assert.deepEqual(parts, [673.91, 326.09]);
  assert.equal(Math.round((parts[0] + parts[1]) * 100), 100000);
});

test("G-04: خيل مالك الإسطبل يأخذ نصيبه بالأيام، وخيل خرج 11 أكتوبر يأخذ 10 أيام فقط", () => {
  const s = stable(6);
  s.expenses = [{ ...s.expenses[0], cost: 7200 }];
  s.horses[0].exitDate = "2026-10-11"; // 10 أيام (يوم الخروج لا يُحتسب، D-106)
  const parts = s.horses.map((h) => horseCost(s, h, "2026-10", "2026-10-31").other);
  // الأوزان: 10 + 5×31 = 165. 7,200×10÷165 = 436.36، و7,200×31÷165 = 1,352.73 (والهللات الباقية للأسبق).
  assert.equal(parts[0], 436.36);
  assert.equal(parts[5], 1352.72); // خيل ملك الإسطبل (status private)
  assert.equal(Math.round(parts.reduce((n, x) => n + x, 0) * 100), 720000);
});

test("G-04: القسمة بالأوزان لا تضيّع هللة وتطابق القسمة بالتساوي عند تساوي الأيام", () => {
  assert.deepEqual(weightedShares(1000, [["a", 31], ["b", 31], ["c", 31]]), { a: 333.34, b: 333.33, c: 333.33 });
  assert.deepEqual(weightedShares(0.01, [["a", 1], ["b", 30]]), { a: 0, b: 0.01 });
  assert.deepEqual(weightedShares(100, [["a", 0], ["b", 0]]), {});
});
