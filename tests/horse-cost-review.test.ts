import assert from "node:assert/strict";
import test from "node:test";
import { emptyState } from "../functions/src/domain";
import { horseCost } from "../functions/src/estimates";
import { financialSummary, monthMovement } from "../functions/src/finance";

const month = "2026-11";
const today = "2026-11-15";
const gap = "التغذية المسجلة لا تغطي كامل الفترة: تبن";

function fixture(from: string, through?: string) {
  const s = emptyState();
  s.mealTypes = [{ id: "hay", name: "تبن", unit: "كجم", itemKind: "feed", pricePerUnit: 2.35,
    batchCostFrom: "2026-10-01", autoFeedingFrom: from, autoFeedingThrough: through }];
  s.horses = [{ id: "h1", name: "خيل ١", status: "private", entryDate: "2026-10-01",
    feeding: [{ mealTypeId: "hay", quantity: 1 }] }];
  return s;
}

// إسطبلي (العطل 50، D-014 وD-131، الجولة السادسة): شراء الإسطبل صنفًا لا ينقص تكلفة خيل لا يأكله (كان المتوقع [["شوفان"], []]). التنبيه يبقى لفاتورة
// على خيل محدد ليس الصنف في برنامجه.
test("a stock purchase flags only a named horse whose plan lacks the item", () => {
  const s = fixture("2026-10-01", "2026-11-14");
  s.horses.push({ ...s.horses[0], id: "h2", name: "خيل ٢" });
  const bedding = { id: "bedding", name: "نشارة", itemKind: "supply" };
  s.mealTypes.push(bedding);
  const purchase = { id: "buy-bedding", expenseKind: "feed_purchase", allocationScope: "all_active",
    mealTypeId: bedding.id, frequency: "once", incurredAt: today, cost: 17.99 };
  s.expenses.push(purchase);
  const notes = () => s.horses.map(h => horseCost(s, h, month, today).missingFeed);
  assert.deepEqual(notes(), [[], []]);
  s.mealTypes.push({ id: "oats", name: "شوفان", itemKind: "feed", unit: "كجم", pricePerUnit: 3 });
  s.expenses.push({ ...purchase, id: "buy-oats", mealTypeId: "oats" });
  s.horses[1].feeding = [...s.horses[1].feeding, { mealTypeId: "oats", quantity: 1 }];
  assert.deepEqual(notes(), [[], []]);
  Object.assign(s.expenses.at(-1)!, { allocationScope: "selected", horseIds: ["h1", "h2"] });
  assert.deepEqual(notes(), [["شوفان"], []]);
});

for (const [label, from, through, expected] of [
  ["recorded through yesterday", "2026-11-01", "2026-11-14", []],
  ["yesterday missing", "2026-11-01", "2026-11-13", [gap]],
  ["first deduction due yesterday", "2026-11-14", undefined, [gap]],
  ["first deduction due today", today, undefined, []],
] as const) {
  test(label, () => {
    const s = fixture(from, through);
    assert.deepEqual(horseCost(s, s.horses[0], month, today).missingFeed, expected);
  });
}

test("on the first day a prior-month gap belongs only to the prior month", () => {
  const s = fixture("2026-10-01", "2026-10-30");
  const cost = (m: string) => horseCost(s, s.horses[0], m, "2026-11-01");
  assert.deepEqual(cost("2026-10").missingFeed, [gap]);
  assert.deepEqual(cost(month).missingFeed, []);
  s.mealTypes[0].autoFeedingThrough = "2026-10-31";
  assert.deepEqual(cost("2026-10").missingFeed, []);
});

test("food, other costs and monthly net retain their pre-fix halala amounts", () => {
  const s = fixture("2026-11-01", "2026-11-14");
  s.inventoryTransactions.push({ id: "issue", movementKind: "feeding", mealTypeId: "hay",
    feedingDate: "2026-11-14", breakdown: [{ horseId: "h1", quantity: 1, batchPortions: [], batchCostCents: 235 }] });
  s.expenses.push({ id: "upkeep", expenseKind: "operating", frequency: "once", incurredAt: today, cost: 12.34 });
  for (const asOf of [today, "2026-11-16"]) {
    const summary = financialSummary(s, month, asOf);
    const cost = horseCost(s, s.horses[0], month, asOf);
    const net = monthMovement(s, month, summary).net;
    assert.notEqual(net, null);
    assert.deepEqual([cost.food, cost.other, summary.horses[0].food, summary.other, net!]
      .map(amount => Math.round(amount * 100)), [235, 1234, 235, 1234, -1469]);
  }
});
