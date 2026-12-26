// إسطبلي (٢٢ ديسمبر ٢٠٢٦، تجربة السامسونج، الجولة ١): العطل 4 («فرق الجرد» في التقرير)، وتنبيه نفاد المخزون بعد الشراء (D-125).
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import * as alertsModule from "../functions/src/alerts";
import { financialSummary, monthMovement } from "../functions/src/finance";

const admin: Actor = { uid: "boss", role: "admin", displayName: "المدير" };
let seq = 0;
const run = (s: State, action: string, data: Record<string, unknown>, id?: string, at = "2026-12-22T09:00:00.000Z") =>
  applyCommand(s, admin, { action, id, data, requestId: "stock_" + String(++seq).padStart(4, "0") }, at);
/** «شعير»: 10 أكياس × 40 كجم بـ600، ثم صرف كيس يدويًا: 9 أكياس بقيمة 540. */
function barley() {
  let s = run(emptyState(), "meal.save", { name: "شعير", unit: "كيس", feedingUnit: "كجم", feedingUnitsPerPurchaseUnit: 40, minThreshold: 2, itemKind: "feed" });
  const id = s.mealTypes[0].id;
  s = run(s, "stock.purchase", { amount: 10, total: 600, paidAt: "2026-12-22", method: "cash" }, id);
  return { s: run(s, "stock.move", { type: "remove", amount: 1, reason: "صرف يدوي" }, id), id };
}
const report = (s: State) => financialSummary(s, "2026-12", "2026-12-22").consumption;

test("العطل 4: أول «تأكيد المتوفر» بنقص 10 كجم × 1.50 = فرق جرد 15.00 في التقرير والصافي", () => {
  const { s, id } = barley();
  const before = monthMovement(s, "2026-12").net!;
  const after = run(s, "stock.reconcile", { activate: true, actualQuantity: 8.75, reason: "فرق وزن عند الجرد" }, id);
  assert.equal(after.inventoryTransactions.at(-1)!.movementKind, "feeding_activation");
  assert.equal(report(after).countDifference, 15);
  assert.equal(monthMovement(after, "2026-12").net, Math.round((before - 15) * 100) / 100);
  // وجرد ثانٍ بعده بزيادة كيس ربع يُحسب معه.
  const again = run(after, "stock.reconcile", { actualQuantity: 8.5, reason: "جرد" }, id, "2026-12-22T10:00:00.000Z");
  assert.equal(report(again).countDifference, 30);
});
test("العطل 4: رصيد افتتاحي لصنف لم يكن له متوفر ليس فرق جرد", () => {
  let s = run(emptyState(), "meal.save", { name: "برسيم", unit: "بالة", feedingUnit: "بالة", feedingUnitsPerPurchaseUnit: 1, minThreshold: 2, itemKind: "feed" });
  s = run(s, "stock.reconcile", { activate: true, actualQuantity: 5, reason: "جرد افتتاحي", costMode: "price", unitPrice: 20 }, s.mealTypes[0].id);
  assert.equal(report(s).countDifference, 0);
});

test("D-125: تنبيه نفاد المخزون يختفي بعد الشراء، ويبقى ما دام الصنف نافدًا، ولكل صنف أحدث تنبيه", () => {
  const alert = (id: string, kind: string, mealTypeId?: string, createdAt = "2026-12-22T01:00:00Z") => ({ id, kind, mealTypeId, createdAt });
  const list = [alert("m", "management_message"), alert("e2", "stock_empty", "barley", "2026-12-22T05:00:00Z"), alert("l", "stock_low", "barley"), alert("e1", "stock_empty", "barley"),
    alert("gone", "stock_empty", "deleted")];
  const ids = (currentStock: number) => alertsModule.currentAlerts(list, [{ id: "barley", currentStock, minThreshold: 2 }]).map((x) => x.id);
  assert.deepEqual(ids(0), ["m", "e2"]);
  assert.deepEqual(ids(1), ["m", "l"]);
  assert.deepEqual(ids(8.75), ["m"], "350 كجم بعد الشراء");
  assert.equal(alertsModule.currentAlerts(list, undefined).length, 5, "قبل وصول الأصناف لا يختفي شيء");
});
