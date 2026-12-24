import type { Row, State } from "./domain";
import {
  addFeedBatch,
  takeFeedBatches,
  type FeedBatch,
  type FeedPortion,
} from "./feed-batches";
import { countedDifference, stockPrecision } from "./feeding";
import { businessDay } from "./dates";

/** A transition never invents old invoices or changes previously calculated days. */
export function initializeFeedBatches(
  meal: Row,
  now: string,
  history: Row[] = [],
) {
  if (meal.feedBatches) return;
  meal.feedBatches = [];
  meal.batchCostFrom = businessDay(now);
  meal.legacyFeedPrice = Number(meal.pricePerUnit || 0);
  // Recover only a complete, unambiguous FIFO movement chain. Corrections or
  // returns without original lot links need explicit valuation, never guesses.
  const rows = history
    .filter((t) => t.mealTypeId === meal.id)
    .sort(
      (a, b) =>
        String(a.createdAt).localeCompare(String(b.createdAt)) ||
        a.id.localeCompare(b.id),
    );
  let recovered: FeedBatch[] = [],
    balance = 0,
    safe = rows.length > 0;
  for (const t of rows) {
    if (!safe) break;
    if (
      !Number.isFinite(t.amount) ||
      !Number.isFinite(t.balance) ||
      !Number.isFinite(Date.parse(t.createdAt)) ||
      (t.unit && t.unit !== meal.unit) ||
      [
        "purchase_correction",
        "feeding_correction",
        "opening_valuation",
      ].includes(t.movementKind)
    ) {
      safe = false;
      break;
    }
    const delta = t.type === "add" ? t.amount : -t.amount;
    if (stockPrecision(balance + delta) !== t.balance) {
      safe = false;
      break;
    }
    if (delta > 0) {
      if (t.movementKind === "purchase" && t.total > 0)
        recovered = addFeedBatch(recovered, t.id, t.createdAt, delta, t.total);
      else
        recovered.push({
          id: t.id,
          receivedAt: t.createdAt,
          quantity: delta,
          remaining: delta,
          valueCents: 0,
          remainingCents: 0,
          unvalued: true,
        });
    } else if (delta < 0)
      recovered = takeFeedBatches(
        recovered,
        Math.min(-delta, Math.max(0, balance)),
        t.createdAt,
      ).batches;
    balance = t.balance;
  }
  if (safe && balance === meal.currentStock) meal.feedBatches = recovered;
  else if (meal.currentStock > 0)
    addUnvaluedStock(
      meal,
      `opening_${meal.id}`,
      meal.currentStock,
      businessDay(now) + "T00:00:00+03:00",
    );
}
export function addUnvaluedStock(
  meal: Row,
  id: string,
  quantity: number,
  now: string,
) {
  if (!(quantity > 0)) return;
  meal.feedBatches.push({
    id,
    receivedAt: now,
    quantity,
    remaining: quantity,
    valueCents: 0,
    remainingCents: 0,
    unvalued: true,
  });
}
/** Consumption beyond the recorded stock is priced at the latest purchase
 * price instead of staying uncosted. The pseudo-lot never holds stock; when a
 * new purchase covers the shortage, the small price difference stays with the
 * new lot and recorded days are not recosted. */
export const LAST_PRICE_LOT = "last_price";
export function priceShortage<T extends { portions: FeedPortion[]; uncosted: number; valueCents: number }>(
  meal: Row,
  valuation: T,
): T {
  const unvalued = valuation.portions
    .filter((p) => p.unvalued)
    .reduce((n, p) => n + p.quantity, 0);
  const shortage = stockPrecision(valuation.uncosted - unvalued);
  const price = Number(meal.pricePerUnit || 0);
  if (!(shortage > 0) || !(price > 0)) return valuation;
  const valueCents = Math.round(shortage * price * 100);
  return {
    ...valuation,
    portions: [
      ...valuation.portions,
      { batchId: LAST_PRICE_LOT, quantity: shortage, valueCents, lastPrice: true } as FeedPortion,
    ],
    uncosted: stockPrecision(valuation.uncosted - shortage),
    valueCents: valuation.valueCents + valueCents,
  };
}

/** Stock added by a count or a manual correction always carries a value:
 * the latest purchase price, another unit price, or an explicit no-cost lot. */
export type AddedStockCost = { costMode?: unknown; unitPrice?: unknown };
export function addedStockValueCents(meal: Row, quantity: number, cost: AddedStockCost) {
  const mode = cost.costMode;
  if (mode === undefined || mode === null || mode === "")
    throw new Error("حدد قيمة الكمية المضافة: بآخر سعر شراء، أو بسعر آخر، أو بدون تكلفة. حدّث التطبيق إذا لم يظهر هذا الخيار");
  if (mode === "none") return 0;
  const price =
    mode === "last"
      ? Number(meal.pricePerUnit || 0)
      : mode === "price"
        ? Number(cost.unitPrice)
        : NaN;
  if (!Number.isFinite(price) || price <= 0)
    throw new Error(mode === "last"
      ? "لا يوجد سعر شراء سابق لهذا الصنف؛ أدخل سعر الوحدة أو اختر بدون تكلفة"
      : "أدخل سعر وحدة صحيحًا للكمية المضافة");
  return Math.round(quantity * price * 100);
}
export function addCountedStock(meal: Row, id: string, quantity: number, now: string, cost: AddedStockCost) {
  if (!(quantity > 0)) return;
  const valueCents = addedStockValueCents(meal, quantity, cost);
  meal.feedBatches.push({
    id,
    receivedAt: now,
    quantity,
    remaining: quantity,
    valueCents,
    remainingCents: valueCents,
    ...(valueCents === 0 ? { noCost: true } : {}),
  });
}
/** إسطبلي (العطل 83): صنف كل ما دخل المخزن منه اختير له «بدون تكلفة» (ملح لعق هدية): تكلفته صفر معروفة، فلا يُطلب له سعر. وما دخله شيء بسعر أو بلا سعر معروف، أو لم يدخله شيء بعد، يُطلب سعره. */
export const freeItem = (meal: Row) => {
  const batches = (meal.feedBatches || []) as FeedBatch[];
  return !(Number(meal.pricePerUnit) > 0) && batches.length > 0 && batches.every((b) => b.noCost);
};
export function purchaseFeedBatch(
  meal: Row,
  id: string,
  quantity: number,
  total: number,
  now: string,
  history: Row[] = [],
) {
  initializeFeedBatches(meal, now, history);
  // A prior shortage remains a shortage, rather than being silently funded at a new price.
  const shortage = Math.max(0, -Number(meal.currentStock || 0));
  meal.feedBatches = addFeedBatch(meal.feedBatches, id, now, quantity, total);
  if (shortage) {
    const taken = takeFeedBatches(
      meal.feedBatches,
      Math.min(shortage, quantity),
      now,
    );
    meal.feedBatches = taken.batches;
    return taken;
  }
  return null;
}
export function batchStockValue(meal: Row) {
  const batches: FeedBatch[] = meal.feedBatches || [];
  return {
    value: batches.reduce((n, b) => n + b.remainingCents, 0) / 100,
    unvalued: stockPrecision(
      batches.filter((b) => b.unvalued).reduce((n, b) => n + b.remaining, 0),
    ),
  };
}
export function validateBatchBalance(meal: Row) {
  if (!meal.feedBatches) return;
  const quantity = stockPrecision(
    (meal.feedBatches as FeedBatch[]).reduce((n, b) => n + b.remaining, 0),
  );
  if (quantity !== stockPrecision(Math.max(0, Number(meal.currentStock))))
    throw new Error("مجموع الدفعات لا يطابق كمية المخزون؛ لم تحفظ العملية");
}
/** An explicit invoice correction can revalue recorded consumption, but closed
 * summaries stay frozen. Their difference becomes a current-period adjustment.
 */
export function correctFeedBatch(
  s: State,
  meal: Row,
  id: string,
  quantity: number,
  total: number,
  stockDelta: number,
  correctionId: string,
  today: string,
) {
  const batch: FeedBatch | undefined = meal.feedBatches?.find(
    (b: FeedBatch) => b.id === id,
  );
  if (!batch) return;
  // الرصيد السالب عجز لا تملكه أي دفعة (meal.currentStock هنا ما زال رصيد ما قبل التصحيح).
  // الزيادة المصححة تسد العجز أولًا كما يفعل الشراء الجديد، فيُحسب ما سده مستهلكًا من الدفعة
  // (يظهر في otherConsumedCents) ولا يُعاد تسعير أيام العجز المسجلة بآخر سعر.
  const shortage =
    stockDelta > 0
      ? Math.min(stockDelta, Math.max(0, -Number(meal.currentStock || 0)))
      : 0;
  const used = stockPrecision(batch.quantity - batch.remaining),
    remaining = stockPrecision(batch.remaining + stockDelta - shortage);
  if (remaining < 0 || quantity < used || remaining > quantity)
    throw new Error(
      "الكمية المصححة أقل من المصروف من الدفعة؛ راجع الجرد أولًا",
    );
  const cents = Math.round(total * 100),
    oldCents = batch.valueCents;
  const newRemainingCents = quantity
    ? Math.round((cents * remaining) / quantity)
    : 0;
  const changes: Row[] = [];
  const active: { movement: Row; portion: Row; part: FeedPortion }[] = [];
  for (const movement of s.inventoryTransactions.filter(
    (t) => t.movementKind === "feeding" && t.mealTypeId === meal.id,
  )) {
    for (const portion of movement.breakdown || []) {
      // إسطبلي (مراجعة المحاسب، 11): ما لم يُعَد إلى المخزون يبقى صرفًا على خيله ولو خرج بتاريخ أسبق (الجرد بعده يغلب)، فيتبعه فرق السعر. كان يُستثنى فيدخل «فرق الجرد».
      if (
        s.inventoryTransactions.some((t) =>
          t.reversalSources?.includes(`${movement.id}:${portion.horseId}`),
        )
      )
        continue;
      const parts: FeedPortion[] = portion.batchPortions || [];
      for (const part of parts.filter((p) => p.batchId === id)) {
        active.push({ movement, portion, part });
      }
    }
  }
  const direct = (of: (t: Row) => boolean) => {
    for (const movement of s.inventoryTransactions.filter((t) => t.mealTypeId === meal.id && of(t)))
      for (const part of (movement.batchPortions || []) as FeedPortion[])
        if (part.batchId === id) active.push({ movement, portion: movement, part });
  };
  direct((t) => t.movementKind === "manual_issue");
  const spent = stockPrecision(active.reduce((n, x) => n + x.part.quantity, 0));
  // وما نقص منها في جرد بعدها: فرق سعره في شهر الجرد (أو شهر التسوية إن كان مقفلًا) كالصرف اليدوي.
  direct(countedDifference);
  let allocatedQuantity = 0,
    allocatedCents = 0;
  // قيمة ما خرج من الدفعة بلا صرف منسوب (جرد، أو عجز سدّته) قبل التصحيح.
  const otherBefore = oldCents - batch.remainingCents - active.reduce((n, x) => n + x.part.valueCents, 0);
  // الجرد يغلب الكمية: 10 جُردت 7 ثم صُحّحت 8، فالناقص في الجرد يبقى بسعره، وفرق الكيسين في شهر الشراء (unattributedCents).
  const gone = stockPrecision(quantity - remaining);
  if (spent > gone)
    throw new Error(
      "تصحيح الكمية يتعارض مع حصص تغذية مسجلة؛ راجع الجرد والكمية الأصلية",
    );
  // ما خرج من الدفعة يقتسم قيمتها ناقص المتبقي، فلا تضيع هللة. وجرد نقص فيه أكثر مما يبقى بعد تصحيح الكمية: بسعر الفاتورة نفسه.
  const exact = stockPrecision(active.reduce((n, x) => n + x.part.quantity, 0)) <= gone;
  for (const { movement, portion, part } of active) {
    allocatedQuantity = stockPrecision(allocatedQuantity + part.quantity);
    const cumulative = Math.round(exact ? ((cents - newRemainingCents) * allocatedQuantity) / gone : (cents * allocatedQuantity) / quantity);
    const next = cumulative - allocatedCents,
      delta = next - part.valueCents;
    allocatedCents = cumulative;
    if (!delta) continue;
    const fed = movement.movementKind === "feeding", manual = movement.movementKind === "manual_issue";
    const issueDay = fed ? movement.feedingDate : businessDay(movement.createdAt);
    changes.push({
      id: fed ? `${movement.id}:${portion.horseId}` : movement.id,
      ...(fed ? { horseId: portion.horseId } : manual ? { manualIssueId: movement.id } : { countId: movement.id }),
      date: issueDay,
      itemKind: movement.itemKind || meal.itemKind || "feed",
      previousCents: part.valueCents,
      valueCents: next,
      closedPeriod: s.financialPeriods.some(
        (p) => p.id === issueDay.slice(0, 7) && p.closed,
      ),
    });
    part.valueCents = next;
    if (fed || manual) portion.batchCostCents = (portion.batchPortions as FeedPortion[]).reduce(
      (n, p) => n + p.valueCents,
      0,
    );
    else movement.countCostCents = Number(movement.countCostCents || 0) + delta;
  }
  batch.quantity = quantity;
  batch.remaining = remaining;
  batch.valueCents = cents;
  batch.remainingCents = newRemainingCents;
  return {
    previousValueCents: oldCents,
    valueCents: cents,
    changes,
    correctionId,
    settlementDate: today,
    otherConsumedCents: cents - newRemainingCents - allocatedCents,
    // إسطبلي (مراجعة الجولة السادسة، حكم محمد): ما تغيّر من تلك القيمة يدخل «فرق الجرد» في شهر التصحيح، فتبقى المعادلة: افتتاحي + مشتريات − مصروف ± فرق = متوفر.
    absorbedCents: cents - newRemainingCents - allocatedCents - otherBefore,
  };
}
