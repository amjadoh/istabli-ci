// إسطبلي (العطل 28، D-131): المتوفر بعد تصحيح عملية شراء، دالة واحدة للخادم ولمعاينة النموذج. كانت المعاينة تجمع الكمية المصححة على المتوفر دون أن تطرح
// الأصلية: 20 إلى 18 والمتوفر 97 تعرض 115 بدل 95.
import { money, type Row, type State } from "./domain";
import { purchasePeriod } from "./dates";
import { stockPrecision } from "./feeding";

/**
 * أسطر «مشتريات المخزون» في شهر، ومجموعها رقم التقرير (D-134، الحكم 3): كل فاتورة بما يُحتسب منها في شهرها (`amount`)، ومعها إجماليها الصحيح (`total`)، وتسويات الأشهر
 * المقفلة في شهر تسويتها. يختلف الرقمان حين صُحّحت الفاتورة وشهرها مقفل: 100 صارت 90، فنوفمبر 100 وديسمبر −10؛ وكانت القائمة تكتب 90 تحت عنوان مجموعه 100.
 */
export function monthPurchases(s: State, month: string) {
  const billed = new Map(s.expenses.filter((e) => e.stockTransactionId && !e.purchaseAdjustment).map((e) => [String(e.stockTransactionId), Number(e.cost)]));
  return {
    bills: s.inventoryTransactions.filter((t) => t.movementKind === "purchase" && purchasePeriod(t.paidAt) === month).map((purchase) => {
      const latest = s.inventoryTransactions.find((t) => t.id === purchase.latestCorrectionId) || purchase, total = Number(latest.correctedTotal ?? purchase.total);
      return { purchase, quantity: Number(latest.correctedQuantity ?? purchase.amount), total, amount: billed.get(purchase.id) ?? total };
    }).sort((a, b) => String(b.purchase.paidAt).localeCompare(String(a.purchase.paidAt))),
    settlements: s.inventoryTransactions.filter((t) => t.movementKind === "purchase_correction" && t.closedPeriodSettlement && t.cashDelta !== 0 && t.settlementPeriod === month),
  };
}

/** تسوية تكلفة صرف (بعد إقفال شهره) ما زالت في شهر مفتوح: تعود إلى يوم الصرف إن كان شهره مفتوحًا الآن، ويبقى أثرها. */
export function foldUse(correction: Row, closed: Set<string>, by: string, of: (x: Row) => boolean = () => true) {
  if (closed.has(String(correction.batchCorrection?.settlementDate || "").slice(0, 7))) return;
  for (const x of (correction.batchCorrection?.changes || []) as Row[])
    if (x.closedPeriod && of(x) && !closed.has(String(x.date).slice(0, 7))) Object.assign(x, { closedPeriod: false, settlementCancelledBy: by });
}

/**
 * إسطبلي (D-134، الحكم 3): تصحيح شراء وشهره مفتوح وله تسوية من تصحيح سابق (كان شهره مقفلًا): التسوية التي في شهر مفتوح تُلغى وتدخل في الفاتورة، ويبقى أثرها
 * (`settlementCancelled`، ومصروفها بمبلغ صفر، وسدادها ملغى)، والتي في شهر مقفل تبقى. يعيد مجموع الباقية: ما يُطرح من الفاتورة ليبقى المجموع هو المبلغ الصحيح.
 * 100 ← 90 (تسوية ديسمبر −10) ← 210: نوفمبر 210 وديسمبر 0، ولو أُقفل ديسمبر: نوفمبر 220 وديسمبر −10. كان: نوفمبر 210 وديسمبر −10 = 200.
 */
export function foldSettlements(s: State, purchase: Row, period: string, by: { uid: string; at: string; correctionId: string; reason: string }) {
  const closed = new Set(s.financialPeriods.filter((p) => p.closed).map((p) => String(p.id)));
  let kept = 0;
  for (const t of s.inventoryTransactions.filter((x) => x.movementKind === "purchase_correction" && x.originalPurchaseId === purchase.id)) {
    foldUse(t, closed, by.correctionId);
    if (!t.closedPeriodSettlement) continue;
    if (closed.has(t.settlementPeriod)) { kept += Math.round(Number(t.cashDelta) * 100); continue; }
    const expense = s.expenses.find((x) => x.id === t.adjustmentExpenseId), payment = s.expensePayments.find((x) => x.id === t.adjustmentPaymentId);
    if (expense) Object.assign(expense, { settlementCancelled: { cost: expense.cost, at: by.at, by: by.uid, correctionId: by.correctionId }, cost: 0, updatedAt: by.at });
    if (payment) Object.assign(payment, { status: "void", voidReason: by.reason, voidedAt: by.at, voidedBy: by.uid });
    // إسطبلي (D-139): والطرف المقابل على فاتورة الشراء الآجل، إن وُجد.
    const counter = s.expensePayments.find((x) => x.id === t.adjustmentCounterId);
    if (counter) Object.assign(counter, { status: "void", voidReason: by.reason, voidedAt: by.at, voidedBy: by.uid });
    Object.assign(t, { settlementCancelled: { period: t.settlementPeriod, at: by.at, by: by.uid, correctionId: by.correctionId }, closedPeriodSettlement: false, settlementPeriod: period });
  }
  return kept / 100;
}

/** آخر فاتورة شراء للصنف بتاريخها حتى نهاية الشهر، لا بيوم تسجيلها: فاتورة قديمة وصلت متأخرة لا تغيّر سعر الصنف. القاعدة الواحدة لسعر الصنف اليوم ولسعر الشهر المفتوح. */
export const latestBill = (s: Pick<State, "inventoryTransactions">, mealId: string, month = "9999-12") => s.inventoryTransactions
  .filter((t) => t.movementKind === "purchase" && t.mealTypeId === mealId && purchasePeriod(t.paidAt) <= month)
  .sort((a, b) => String(a.paidAt).localeCompare(String(b.paidAt)) || String(a.createdAt).localeCompare(String(b.createdAt))).at(-1);
/** سعر الوحدة في آخر شراء للصنف حتى نهاية الشهر، بما يُحتسب من فاتورته في شهرها (undefined إن لم يُشترَ). سعر الشهر المفتوح للتعديل منه: لا يغيّره شراء شهر بعده، ولا تصحيح سُوّي في شهر بعده؛ وتسوية شهره أو ما قبله تدخل فيه. */
export function purchasePriceAt(s: Pick<State, "inventoryTransactions" | "expenses">, mealId: string, month: string) {
  const bill = latestBill(s, mealId, month);
  const expense = bill && s.expenses.find((e) => e.stockTransactionId === bill.id && !e.purchaseAdjustment);
  // التصحيحات السارية في الشهر: ما دخل الفاتورة نفسها، وما سُوّي حتى نهايته. السعر كما حُفظ يوم التصحيح، فلا يغيّره فتح الشهر وإقفاله.
  const fixes = bill ? s.inventoryTransactions.filter((t) => t.movementKind === "purchase_correction" && t.originalPurchaseId === bill.id && (!t.closedPeriodSettlement || String(t.settlementPeriod) <= month))
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt))) : [];
  const total = money(Number(expense?.cost ?? bill?.total) + fixes.filter((t) => t.closedPeriodSettlement).reduce((n, t) => n + Number(t.cashDelta || 0), 0));
  const amount = Number(fixes.at(-1)?.correctedQuantity ?? expense?.quantity ?? bill?.amount);
  return amount > 0 && total > 0 ? Number((total / amount).toFixed(8)) : undefined;
}
/** `original` عملية الشراء الأصلية، و`amount` كميتها الصحيحة. جرد فعلي بعد الشراء يغلب: المتوفر يبقى كما جُرد. */
export function correctedPurchaseStock(s: Pick<State, "inventoryTransactions" | "mealTypes">, original: Row, amount: number) {
  const previous = s.inventoryTransactions.find((t) => t.id === (original.latestCorrectionId || original.id)) || original;
  const quantityDelta = stockPrecision(amount - Number(previous.correctedQuantity ?? original.amount));
  const reconciled = s.inventoryTransactions.some((t) => t.mealTypeId === original.mealTypeId &&
    ["reconciliation", "feeding_activation"].includes(t.movementKind) && t.createdAt >= original.createdAt);
  const stockDelta = reconciled ? 0 : quantityDelta;
  return { reconciled, quantityDelta, stockDelta, balance: stockPrecision(Number(s.mealTypes.find((m) => m.id === original.mealTypeId)?.currentStock || 0) + stockDelta) };
}
