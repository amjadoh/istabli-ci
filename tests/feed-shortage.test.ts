import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type State } from "../functions/src/domain";
import { horseCost } from "../functions/src/estimates";
import { batchStockValue } from "../functions/src/feed-valuation";

// إسطبلي: الرصيد السالب (عجز مسعّر بآخر سعر) لا يملك دفعات. أي كمية تعود للمخزون
// وهو في عجز تسد العجز أولًا كما يفعل الشراء، ولا يدخل الدفعات إلا ما زاد عليه.
// كان تخطي وجبة أو خروج خيل أو تصحيح كمية فاتورة في العجز يُرفض بفحص توازن الدفعات.
const admin = { uid: "admin", role: "admin" as const, displayName: "مدير" };
const send = (s: State, action: string, id: string, data: any, now: string, requestId: string) =>
  applyCommand(s, admin, { action, id, data, requestId }, now);

/** تفعيل الخصم التلقائي من ٢٠٢٦-١٠-٢٥ بجرد صفر، ثم شراء ٢ كجم بـ٢٠ ريال (١٠ للكيلو).
 * الجرد قبل الشراء حتى لا يلغي أثر تصحيح كمية الفاتورة على الرصيد. */
function started(horses: { id: string; quantity: number }[] = [{ id: "horse", quantity: 1 }]) {
  const s = emptyState();
  s.mealTypes = [{ id: "feed", name: "شعير", unit: "كجم", feedingUnit: "كجم", feedingUnitsPerPurchaseUnit: 1,
    pricePerUnit: 0, currentStock: 0, minThreshold: 1 }];
  s.horses = horses.map(h => ({ id: h.id, name: "خيل " + h.id, status: "private", entryDate: "2026-10-20",
    feeding: [{ mealTypeId: "feed", quantity: h.quantity, frequency: "daily" }] }));
  const active = send(s, "stock.reconcile", "feed", { actualQuantity: 0, activate: true, reason: "جرد البداية" },
    "2026-10-24T09:00:00Z", "shortage_activation");
  return send(active, "stock.purchase", "feed", { amount: 2, total: 20, paidAt: "2026-10-24", method: "cash" },
    "2026-10-24T12:00:00Z", "shortage_purchase");
}
const meal = (s: State) => s.mealTypes[0];
const remaining = (s: State) => meal(s).feedBatches.map((b: any) => [b.id, b.remaining, b.remainingCents]);

test("skipping a lot-priced meal during a shortage reduces the shortage instead of refilling the lot", () => {
  const skip = (now: string) => send(started(), "feeding.skip", "horse",
    { mealTypeId: "feed", date: "2026-10-25", reason: "لم تقدم الوجبة" }, now, "skip_in_shortage");
  // بعد منتصف ليل الرياض مباشرة: يُخصم ٢٥–٢٩ قبل التخطي (٢ كجم من الدفعة و٣ بآخر سعر، الرصيد −٣).
  const midnight = skip("2026-10-29T21:01:00Z");
  assert.equal(meal(midnight).currentStock, -2);
  assert.deepEqual(remaining(midnight), [["shortage_purchase", 0, 0]]);
  assert.equal(horseCost(midnight, midnight.horses[0], "2026-10").food, 40); // ١٠ من الدفعة + ٣٠ بآخر سعر
  const reversal = midnight.inventoryTransactions.find(t => t.movementKind === "feeding_correction")!;
  assert.equal(reversal.amount, 1);
  assert.deepEqual(reversal.shortageValuation, {
    portions: [{ batchId: "shortage_purchase", quantity: 1, valueCents: 1000 }], valueCents: 1000 });
  // ليست مسألة توقيت: التخطي نفسه ظهرًا يعطي النتيجة نفسها.
  const noon = skip("2026-10-30T09:00:00Z");
  assert.equal(meal(noon).currentStock, -2);
  assert.deepEqual(meal(noon).feedBatches, meal(midnight).feedBatches);
});

test("an exit reversal during a shortage returns to its lot only what exceeds the shortage", () => {
  // «أ» (٢ كجم) يأخذ الدفعة كلها و«ب» (١ كجم) بآخر سعر؛ الرصيد −١ بعد يوم ٢٥.
  let s = started([{ id: "a", quantity: 2 }, { id: "b", quantity: 1 }]);
  s = send(s, "horse.checkout", "a", { exitDate: "2026-10-24", exitReason: "customer_request" },
    "2026-10-25T21:00:00Z", "exit_in_shortage");
  assert.equal(meal(s).currentStock, 1);
  // ١ كجم من الكيلوين المعادين سد العجز، وبقي ١ كجم في دفعته الأصلية بسعره الأصلي.
  assert.deepEqual(remaining(s), [["shortage_purchase", 1, 1000]]);
  assert.equal(batchStockValue(meal(s)).value, 10);
  assert.equal(horseCost(s, s.horses.find(h => h.id === "a")!, "2026-10").food, 0);
  assert.equal(horseCost(s, s.horses.find(h => h.id === "b")!, "2026-10").food, 10);
});

test("a purchase quantity correction during a shortage covers the shortage first, like a new purchase", () => {
  // عند منتصف الليل يُخصم ٢٥–٢٩ (الرصيد −٣) ثم تُصحح الفاتورة من ٢ كجم/٢٠ إلى ١٠ كجم/١٢٠.
  const s = send(started(), "stock.purchase.correct", "shortage_purchase",
    { amount: 10, total: 120, reason: "الكمية الصحيحة في الفاتورة", expectedCorrectionId: "shortage_purchase" },
    "2026-10-29T21:02:00Z", "correct_in_shortage");
  assert.equal(meal(s).currentStock, 5);
  assert.deepEqual(remaining(s), [["shortage_purchase", 5, 6000]]);
  const correction = s.inventoryTransactions.find(t => t.id === "correct_in_shortage")!;
  assert.equal(correction.stockDelta, 8);
  // الكيلوان المسجلان من الدفعة صارا بالسعر المصحح (١٢)، والعجز بقي بآخر سعر وقت تسجيله (١٠).
  assert.deepEqual(correction.batchCorrection.changes.map((c: any) => [c.date, c.previousCents, c.valueCents]),
    [["2026-10-25", 1000, 1200], ["2026-10-26", 1000, 1200]]);
  assert.equal(correction.batchCorrection.otherConsumedCents, 3600); // ٣ كجم سدت العجز من الدفعة
  assert.equal(horseCost(s, s.horses[0], "2026-10").food, 54);
  assert.equal(s.expenses[0].cost, 120);
  assert.equal(s.expensePayments[0].amount, 120);
});
