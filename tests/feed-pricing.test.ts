import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type State } from "../functions/src/domain";
import { consumeScheduledFeeding } from "../functions/src/feeding-stock";
import { horseCost } from "../functions/src/estimates";
import { batchStockValue, LAST_PRICE_LOT } from "../functions/src/feed-valuation";
import { feedAvailable } from "../functions/src/feeding";

const actor = { uid: "admin", role: "admin" as const, displayName: "مدير" };
let seq = 0;
const run = (s: State, action: string, data: any, day: string, id = "feed", requestId = "pricing_" + ++seq) =>
  applyCommand(s, actor, { action, id, data, requestId }, day + "T12:00:00Z");

function initial() {
  const s = emptyState();
  s.mealTypes = [{ id: "feed", name: "شعير", unit: "كجم", feedingUnit: "كجم", feedingUnitsPerPurchaseUnit: 1,
    pricePerUnit: 0, currentStock: 0, minThreshold: 1 }];
  s.horses = [{ id: "horse", name: "خيل", status: "private", entryDate: "2026-10-20",
    feeding: [{ mealTypeId: "feed", quantity: 1, frequency: "daily" }] }];
  return s;
}
/** 2 kg bought at 10/kg, automatic deduction active from 25/10. */
function started() {
  let s = run(initial(), "stock.purchase", { amount: 2, total: 20, paidAt: "2026-10-24", method: "cash" }, "2026-10-24");
  return run(s, "stock.reconcile", { actualQuantity: 2, activate: true, reason: "تأكيد الرصيد" }, "2026-10-24");
}

test("consumption beyond stock is priced at the latest purchase price instead of staying uncosted", () => {
  const s = consumeScheduledFeeding(started(), "2026-10-29", "2026-10-30T12:00:00Z");
  assert.equal(s.mealTypes[0].currentStock, -3);
  const cost = horseCost(s, s.horses[0], "2026-10");
  assert.equal(cost.food, 50); // 2 kg from the lot (20) + 3 kg at the last price (30)
  assert.ok(!cost.missingFeed.some((m: string) => m.startsWith("تكلفة دفعة غير مكتملة")));
  const parts = s.inventoryTransactions.filter((t) => t.movementKind === "feeding")
    .flatMap((t) => t.breakdown.flatMap((b: any) => b.batchPortions));
  assert.ok(parts.some((p: any) => p.batchId === LAST_PRICE_LOT && p.lastPrice));
});

test("a later purchase covers the shortage at its own price without recosting recorded days", () => {
  let s = consumeScheduledFeeding(started(), "2026-10-29", "2026-10-30T12:00:00Z");
  s = run(s, "stock.purchase", { amount: 10, total: 150, paidAt: "2026-10-30", method: "cash" }, "2026-10-30");
  assert.equal(s.mealTypes[0].currentStock, 7);
  assert.equal(batchStockValue(s.mealTypes[0]).value, 105); // 150 - 3 kg × 15
  assert.equal(horseCost(s, s.horses[0], "2026-10").food, 50);
});

test("skipping a meal priced at the last price returns stock with value, never an unvalued lot", () => {
  let s = consumeScheduledFeeding(started(), "2026-10-29", "2026-10-30T12:00:00Z");
  s = run(s, "stock.purchase", { amount: 10, total: 150, paidAt: "2026-10-30", method: "cash" }, "2026-10-30");
  s = run(s, "feeding.skip", { mealTypeId: "feed", date: "2026-10-29", reason: "لم تقدم" }, "2026-10-30", "horse");
  assert.equal(s.mealTypes[0].currentStock, 8);
  assert.equal(batchStockValue(s.mealTypes[0]).unvalued, 0);
  assert.equal(horseCost(s, s.horses[0], "2026-10").food, 40);
});

test("a count that finds more stock needs a value: last price, another price or explicit no cost", () => {
  const s = started();
  const count = (data: any) => run(s, "stock.reconcile", { actualQuantity: 5, reason: "جرد", ...data }, "2026-10-24");
  assert.throws(() => count({}), /حدد قيمة الكمية المضافة/);
  assert.throws(() => count({ costMode: "price", unitPrice: 0 }), /سعر وحدة صحيحًا/);
  assert.equal(batchStockValue(count({ costMode: "last" }).mealTypes[0]).value, 50);
  assert.equal(batchStockValue(count({ costMode: "price", unitPrice: 12 }).mealTypes[0]).value, 56);
  const free = count({ costMode: "none" });
  assert.equal(batchStockValue(free.mealTypes[0]).value, 20);
  assert.equal(batchStockValue(free.mealTypes[0]).unvalued, 0);
  assert.ok(free.mealTypes[0].feedBatches.some((b: any) => b.noCost && b.quantity === 3));
  // A decrease never asks for a value.
  assert.doesNotThrow(() => run(s, "stock.reconcile", { actualQuantity: 1, reason: "جرد" }, "2026-10-24"));
});

test("a manual stock increase needs a value as well", () => {
  const s = started();
  assert.throws(() => run(s, "stock.move", { type: "add", amount: 1, reason: "تصحيح" }, "2026-10-24"), /حدد قيمة/);
  const next = run(s, "stock.move", { type: "add", amount: 1, reason: "تصحيح", costMode: "last" }, "2026-10-24");
  assert.equal(batchStockValue(next.mealTypes[0]).value, 30);
});

test("a new item has no price until purchased and cannot be added to feeding before that", () => {
  let s = run(initial(), "meal.save", { name: "تبن", unit: "ربطة", pricePerUnit: 99, minThreshold: 1, currentStock: 0 }, "2026-10-24", "", "new_item");
  const item = s.mealTypes.find((m) => m.name === "تبن")!;
  assert.equal(item.pricePerUnit, 0);
  assert.equal(feedAvailable(item), false);
  const horse = s.horses[0];
  const save = (state: State) => run(state, "horse.save", { ...horse, ownerId: "stable", boardingFee: 0,
    feeding: [...horse.feeding, { mealTypeId: item.id, quantity: 1, frequency: "daily" }] }, "2026-10-24", "horse");
  s.users = [{ id: "stable", role: "admin", displayName: "الإسطبل" }];
  assert.throws(() => save(s), /غير متوفر؛ سجّل أول شراء له/);
  s = run(s, "stock.purchase", { amount: 4, total: 80, paidAt: "2026-10-24", method: "cash" }, "2026-10-24", item.id);
  assert.equal(feedAvailable(s.mealTypes.find((m) => m.id === item.id)!), true);
  assert.doesNotThrow(() => save(s));
});
