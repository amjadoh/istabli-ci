// إسطبلي (الجولة السادسة، العطل 68، D-131): ما صُرف من المخزون بلا سعر. يُخفي صافي الشهر (recordedConsumption.incomplete)، فيُعرض باسم صنفه ويُحدَّد
// سعره من مكان واحد، ولو حُذف الصنف. الصرف في شهر مقفل لا يُمس: تقريره محفوظ كما هو.
import type { Row, State } from "./domain";
import { businessDay } from "./dates";
import { accountingStart } from "./accounting-boundary";
import { stockPrecision } from "./feeding";
import { batchStockValue, initializeFeedBatches, LAST_PRICE_LOT } from "./feed-valuation";
import { takeFeedBatches, type FeedBatch, type FeedPortion } from "./feed-batches";

type Part = { quantity: number; price: (unit: number, meal?: Row) => void };
const cents = (quantity: number, unit: number) => Math.round(stockPrecision(quantity) * unit * 100);

/** يسعّر حصص صرف (خيل أو صرف يدوي) كميتها غير المسعّرة `uncosted`، ويبقي دفعة المخزون متوازنة: ما خرج منها بلا سعر تُحفظ له قيمته فيها، فتصحيح الصرف يعيده بها. */
function pricePortions(row: Row, uncosted: number, unit: number, meal?: Row) {
  const total = cents(uncosted, unit), portions = (row.batchPortions || []) as FeedPortion[];
  let counted = 0, value = 0;
  for (const p of portions.filter((x) => x.unvalued)) {
    counted = stockPrecision(counted + p.quantity);
    const next = cents(counted, unit) - value, batch = ((meal?.feedBatches || []) as FeedBatch[]).find((b) => b.id === p.batchId);
    value += next; p.valueCents += next; delete p.unvalued;
    if (batch) batch.valueCents += next;
  }
  const rest = stockPrecision(uncosted - counted);
  if (rest > 0) portions.push({ batchId: LAST_PRICE_LOT, quantity: rest, valueCents: total - value, lastPrice: true });
  row.batchPortions = portions;
  row.batchCostCents = Number(row.batchCostCents || 0) + total;
  row.uncostedQuantity = 0;
}
const unpricedShare = (row: Row) => Number(row.uncostedQuantity || 0) > 0 ? Number(row.uncostedQuantity) : row.batchCostCents == null ? Number(row.amount || 0) : 0;
/** نقص جرد قديم فيه جزء مسعّر وجزء بلا سعر: كمية ما لا سعر له من تتابع حركات الصنف قبله، بشرط أن تعيد القيمة المحفوظة نفسها. `undefined`: لا تُستعاد. */
function replayedQuantity(t: Row, history: Row[]) {
  if (!(Number(t.delta) < 0) || !(Number(t.countCostCents) > 0) || !(Number(t.previousBalance) > 0)) return undefined;
  const meal = { id: t.mealTypeId, unit: t.unit || history.find((x) => x.mealTypeId === t.mealTypeId && x.unit)?.unit, currentStock: Number(t.previousBalance) } as unknown as Row;
  initializeFeedBatches(meal, String(t.createdAt), history.slice(0, history.indexOf(t)));
  const before = batchStockValue(meal), after = batchStockValue({ ...meal, feedBatches: takeFeedBatches(meal.feedBatches, Math.min(-Number(t.delta), Number(t.previousBalance)), String(t.createdAt)).batches } as Row);
  return Math.round((before.value - after.value) * 100) === Number(t.countCostCents) ? stockPrecision(after.unvalued - before.unvalued) : undefined;
}
/** كمية فرق الجرد التي لا سعر لها (سالبة للنقص). سجل قديم لا يحفظها: ما غطّى رصيدًا سالبًا، أو ما تعيده الحركات قبله، وإلا الفرق كله. */
const uncountedQuantity = (t: Row, history: Row[]) => t.countUnpricedQuantity ?? (Number(t.previousBalance) < 0 && Number(t.delta) > 0
  ? stockPrecision(Math.min(0, Number(t.balance)) - Number(t.previousBalance)) : replayedQuantity(t, history) ?? Number(t.delta));

/** حركة تدخل تكلفة الشهر بلا سعر كامل: كمياتها غير المسعّرة وكيف تُسعَّر. القاعدة نفسها التي تجعل صافي الشهر غير مكتمل. */
export function unpricedParts(t: Row, reversed: Set<string>, history: Row[]): Part[] {
  if (t.movementKind === "feeding") return ((t.breakdown || []) as Row[]).filter((x) => !reversed.has(t.id + ":" + x.horseId)).flatMap((x): Part[] => {
    if (x.batchCostCents == null && Number(x.unitPrice) > 0 && !(x.uncostedQuantity > 0)) return [];
    const quantity = unpricedShare(x);
    return quantity > 0 ? [{ quantity, price: (unit, meal) => { if (x.batchCostCents == null) x.unitPrice = unit; else pricePortions(x, quantity, unit, meal); } }] : [];
  });
  if (t.type === "remove" && (!t.movementKind || t.movementKind === "manual_issue")) {
    const quantity = unpricedShare(t);
    return quantity > 0 ? [{ quantity, price: (unit, meal) => pricePortions(t, quantity, unit, meal) }] : [];
  }
  if (countedDifference(t) && t.delta && (!Number.isSafeInteger(t.countCostCents) || t.countUnpriced)) {
    const quantity = uncountedQuantity(t, history);
    return [{ quantity: Math.abs(quantity), price: (unit) => {
      const known = quantity === Number(t.delta) || !Number.isSafeInteger(t.countCostCents) ? 0 : t.countCostCents;
      t.countCostCents = known - Math.sign(quantity) * cents(Math.abs(quantity), unit);
      delete t.countUnpriced;
    } }];
  }
  return [];
}
/** إسطبلي (العطل 4، ٢٢ ديسمبر): أول «تأكيد المتوفر» يفعّل الصرف التلقائي (feeding_activation)، ونقصه أو زيادته على رصيد موجود فرق جرد
 *  كغيره: نزلت قيمة المخزون 15 ولم تظهر في التقرير. ويُستثنى إدخال رصيد افتتاحي لصنف لم يكن له متوفر: ليس فرقًا ولا ربحًا. */
export const countedDifference = (t: Row) => t.movementKind === "reconciliation" ||
  (t.movementKind === "feeding_activation" && (Number(t.delta) < 0 || Number(t.previousBalance) > 0));
export const movementMonth = (t: Row) => String(t.movementKind === "feeding" ? t.feedingDate : businessDay(t.createdAt)).slice(0, 7);
export const reversedPortions = (s: Pick<State, "inventoryTransactions">) => new Set<string>(s.inventoryTransactions.flatMap((t) => t.reversalSources || []));

type Books = Pick<State, "inventoryTransactions"> & Partial<Pick<State, "mealTypes" | "financialPeriods" | "settings">>;
const movementDay = (t: Row) => t.movementKind === "feeding" ? String(t.feedingDate) : businessDay(t.createdAt);
const openMonths = (s: Books) => {
  const closed = new Set((s.financialPeriods || []).filter((p) => p.closed).map((p) => String(p.id)));
  return (t: Row) => !closed.has(movementMonth(t));
};
/** الحركة تدخل حساب التكلفة: منذ بداية الحسابات. شرط واحد لما يُعرض وما يُسعَّر. */
const counted = (s: Books) => { const start = accountingStart(s as State); return (t: Row) => movementDay(t) >= start; };
export type UnpricedItem = { id: string; name: string; unit: string; quantity: number; deleted: boolean };
/** الأصناف التي صُرف منها بلا سعر في الأشهر المفتوحة (أو في `month` وحده)، بأسمائها ولو حُذفت. */
export function unpricedUse(s: Books, month?: string): UnpricedItem[] {
  const inBooks = counted(s), open = openMonths(s), reversed = reversedPortions(s);
  const out = new Map<string, UnpricedItem>();
  for (const t of s.inventoryTransactions) {
    if (!inBooks(t) || (month ? movementMonth(t) !== month : !open(t))) continue;
    const quantity = unpricedParts(t, reversed, s.inventoryTransactions).reduce((n, x) => n + x.quantity, 0);
    if (!(quantity > 0)) continue;
    const id = String(t.mealTypeId), meal = s.mealTypes?.find((m) => m.id === id), row = out.get(id);
    if (row) row.quantity = stockPrecision(row.quantity + quantity);
    else out.set(id, { id, name: String(meal?.name || t.mealName || "صنف"), unit: String(meal?.unit || t.unit || "وحدة"), quantity: stockPrecision(quantity), deleted: !meal });
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
}
/** يسعّر كل ما صُرف من الصنف بلا سعر في الأشهر المفتوحة، ويعيد قيمته (فرق الجرد الزائد يُنقص التكلفة). */
export function priceUnpricedUse(s: Books, mealTypeId: string, unit: number) {
  const meal = s.mealTypes?.find((m) => m.id === mealTypeId), reversed = reversedPortions(s), open = openMonths(s), rows = s.inventoryTransactions.filter((t) => t.mealTypeId === mealTypeId && open(t));
  let quantity = 0;
  for (const t of rows.filter(counted(s))) for (const part of unpricedParts(t, reversed, s.inventoryTransactions)) { quantity = stockPrecision(quantity + part.quantity); part.price(unit, meal); }
  // قيمة المخزون أول الشهر وآخره: صنف حُذف ولم يكن له سعر قط تُحسب قيمة رصيده قبل كل حركة وبعدها بالسعر نفسه.
  // من رصيد الحركة نفسها لا من صفر: ما رُحّل من شهر مقفل افتتاحيٌّ للشهر المفتوح (6 × 10 = 60.00 لا 0.00).
  if (!meal && rows.every((t) => t.stockDeltaCents == null || t.stockDeltaCents === 0)) for (const t of rows) {
    const after = Number(t.balance || 0), before = stockPrecision(after - Number(t.delta ?? (t.type === "add" ? t.amount : -t.amount) ?? 0));
    t.stockDeltaCents = cents(Math.max(0, after), unit) - cents(Math.max(0, before), unit);
  }
  return quantity;
}
