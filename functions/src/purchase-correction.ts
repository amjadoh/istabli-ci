// إسطبلي (العطل 28، D-131): المتوفر بعد تصحيح عملية شراء، دالة واحدة للخادم ولمعاينة النموذج. كانت المعاينة تجمع الكمية المصححة على المتوفر دون أن تطرح
// الأصلية: 20 إلى 18 والمتوفر 97 تعرض 115 بدل 95.
import type { Row, State } from "./domain";
import { stockPrecision } from "./feeding";

/** `original` عملية الشراء الأصلية، و`amount` كميتها الصحيحة. جرد فعلي بعد الشراء يغلب: المتوفر يبقى كما جُرد. */
export function correctedPurchaseStock(s: Pick<State, "inventoryTransactions" | "mealTypes">, original: Row, amount: number) {
  const previous = s.inventoryTransactions.find((t) => t.id === (original.latestCorrectionId || original.id)) || original;
  const quantityDelta = stockPrecision(amount - Number(previous.correctedQuantity ?? original.amount));
  const reconciled = s.inventoryTransactions.some((t) => t.mealTypeId === original.mealTypeId &&
    ["reconciliation", "feeding_activation"].includes(t.movementKind) && t.createdAt >= original.createdAt);
  const stockDelta = reconciled ? 0 : quantityDelta;
  return { reconciled, quantityDelta, stockDelta, balance: stockPrecision(Number(s.mealTypes.find((m) => m.id === original.mealTypeId)?.currentStock || 0) + stockDelta) };
}
