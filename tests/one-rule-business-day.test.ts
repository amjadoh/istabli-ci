// إسطبلي (D-134، البند 12): «فرق الجرد» من تصحيح شراء في أول يوم من بداية الحسابات بيوم الرياض، في أي ساعة. كان ما سُجّل بين 12 و3 صباحًا يسقط: الفرق 0 والصافي 0 بدل 20 و−20.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { financialSummary, monthMovement } from "../functions/src/finance";

mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-10T12:00:00Z") });
const DEC = "2026-12", admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
let seq = 0;
/** بداية الحسابات 1 ديسمبر: شراء 20 بـ200، وجرد 20، ثم تصحيح الشراء إلى 22 بـ220: كيسان بـ20.00 لم يدخلا المتوفر (D-131). */
function corrected([bought, counted, fixed]: string[]) {
  const run = (s: State, action: string, data: any, at: string, id?: string) => applyCommand(s, admin, { action, ...(id ? { id } : {}), requestId: "obd_" + String(++seq).padStart(5, "0"), data }, at);
  let s = run({ ...emptyState(), settings: [{ id: "main", accountingStartDate: "2026-12-01", inventoryPurchasesFromExpenses: true }] } as State, "meal.save", { name: "شعير", unit: "كيس", minThreshold: 1 }, bought);
  const id = s.mealTypes[0].id;
  s = run(s, "stock.purchase", { amount: 20, total: 200, paidAt: "2026-12-01", method: "cash" }, bought, id);
  const bill = s.inventoryTransactions[0].id;
  s = run(s, "stock.reconcile", { actualQuantity: 20, reason: "جرد", activate: true }, counted, id);
  s = run(s, "stock.purchase.correct", { amount: 22, total: 220, reason: "فاتورة", expectedCorrectionId: bill }, fixed, bill);
  const f = financialSummary(s, DEC, "2026-12-10");
  assert.equal(f.openingStockValue! + f.invoicePurchases - f.consumption.manual - f.consumption.feed - f.consumption.countDifference, f.stockValue, "افتتاحي + مشتريات − مصروف ± فرق = متوفر");
  return [f.invoicePurchases, f.consumption.countDifference, f.stockValue, monthMovement(s, DEC, f).net];
}
test("البند 12: 1:30 بعد منتصف ليل 1 ديسمبر بالرياض مثل 9:30 صباحًا: فرق الجرد 20 والمتوفر 200", () => {
  assert.deepEqual(corrected(["2026-11-30T22:10:00Z", "2026-11-30T22:20:00Z", "2026-11-30T22:30:00Z"]), [220, 20, 200, -20]);
  assert.deepEqual(corrected(["2026-12-01T06:10:00Z", "2026-12-01T06:20:00Z", "2026-12-01T06:30:00Z"]), [220, 20, 200, -20]);
});
