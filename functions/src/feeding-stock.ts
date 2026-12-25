import type { Row, State } from "./domain";
import { addFeedingDays, feedingAtDate, feedingMeasure, feedingOnDate, feedingSkipped, horsePresentOn, stockPrecision } from "./feeding";
import {stockCents} from "./stock-values";
import { foldUse } from "./purchase-correction";
import { businessDay } from "./dates";
import { takeFeedBatches, returnFeedPortions, type FeedPortion } from './feed-batches';
import { addUnvaluedStock, validateBatchBalance, priceShortage, LAST_PRICE_LOT } from './feed-valuation';

export const feedingLedgerId = (mealId: string, day: string) => `feeding_${mealId}_${day}`;
export const hasPendingFeeding = (s: State, throughDate: string) => s.mealTypes.some(m =>
  m.autoFeedingFrom && m.autoFeedingFrom <= throughDate &&
  (!m.autoFeedingThrough || m.autoFeedingThrough < throughDate));

/** One immutable aggregate movement per item/day, including the individual horse portions.
 * Never creates expenses or payments. Negative stock preserves the full shortage instead of losing consumption.
 * Seven business days / 300 ledger rows bound Firestore transaction writes; rerun safely for a backlog.
 */
export function consumeScheduledFeeding(input: State, throughDate: string, now = new Date().toISOString(), maxDays = 7): State {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(throughDate)) throw new Error("التاريخ غير صحيح");
  const s = structuredClone(input);
  let movements = 0, changedItems = 0;
  for (const meal of [...s.mealTypes].sort((a, b) => a.id.localeCompare(b.id))) {
    if (!meal.autoFeedingFrom || changedItems >= 80) continue;
    let day = meal.autoFeedingThrough ? addFeedingDays(meal.autoFeedingThrough, 1) : meal.autoFeedingFrom;
    day = day < meal.autoFeedingFrom ? meal.autoFeedingFrom : day;
    if (day <= throughDate) changedItems++;
    let days = 0;
    while (day <= throughDate && days++ < Math.max(1, Math.min(maxDays, 31)) && movements < 300) {
      const id = feedingLedgerId(meal.id, day);
      if (!s.inventoryTransactions.some(t => t.id === id)) {
        const beforeValue=stockCents(meal);
        const breakdown: Row[] = [];
        const measure = feedingMeasure(meal);
        for (const horse of [...s.horses].sort((a,b)=>a.id.localeCompare(b.id))) {
          if (!horsePresentOn(horse, day) || feedingSkipped(horse, meal.id, day)) continue;
          for (const plan of feedingAtDate(horse, day).filter(f => f.mealTypeId === meal.id && feedingOnDate(f, day))) {
            const quantity = Number(plan.quantity || 0);
            if (!(quantity > 0)) continue;
            const amount=stockPrecision(quantity / measure.unitsPerPurchaseUnit);
            const valuation=meal.feedBatches && day>=meal.batchCostFrom
              ? priceShortage(meal,takeFeedBatches(meal.feedBatches,amount,day+'T23:59:59.999+03:00')) : null;
            if(valuation)meal.feedBatches=valuation.batches;
            breakdown.push({ id: horse.id, horseId: horse.id, horseName: horse.name || "", quantity,
              ...(valuation ? {batchPortions:valuation.portions,batchCostCents:valuation.valueCents,uncostedQuantity:valuation.uncosted} : {}),
              amount: stockPrecision(quantity / measure.unitsPerPurchaseUnit),
              feedingUnit: measure.unit, unitPrice: Number(meal.pricePerUnit || 0),
              planVersion: horse.feedingHistory?.filter((v: Row) => v.from <= day).at(-1)?.from || "legacy_daily" });
          }
        }
        const amount = stockPrecision(breakdown.reduce((n, b) => n + b.amount, 0));
        if (amount) {
          meal.currentStock = stockPrecision(Number(meal.currentStock || 0) - amount);
          const afterValue=stockCents(meal);
          s.inventoryTransactions.push({ stockDeltaCents:beforeValue==null || afterValue==null ? null : afterValue-beforeValue, id, mealTypeId: meal.id, mealName: meal.name,
            itemKind: meal.itemKind || "feed", movementKind: "feeding", type: "remove", amount, feedingDate: day,
            unit: meal.unit, breakdown, balance: meal.currentStock,
            reason: "استهلاك التغذية التلقائي", performedBy: "system", createdAt: now });
          movements++;
          validateBatchBalance(meal);
        }
      }
      meal.autoFeedingThrough = day;
      day = addFeedingDays(day, 1);
    }
  }
  return s;
}

/** Compensate recorded portions only, preserving the original movement and its audit trail. */
export function reverseFeedingPortions(s: State, horse: Row, dates: (day: string) => boolean,
  requestId: string, now: string, reason: string, mealTypeId?: string) {
  const closed = new Set(s.financialPeriods.filter(p => p.closed).map(p => String(p.id))), corrections = s.inventoryTransactions.filter(t => t.movementKind === "purchase_correction");
  const totals = new Map<string, { mealId:string; itemKind:string; amount: number; sourceIds: string[]; portions: FeedPortion[]; uncosted: number }>();
  for (const movement of s.inventoryTransactions.filter(t => t.movementKind === "feeding" && dates(t.feedingDate) && (!mealTypeId || t.mealTypeId === mealTypeId))) {
    const meal = s.mealTypes.find(m => m.id === movement.mealTypeId);
    // A later actual count has already absorbed the difference; never credit it a second time.
    if (meal?.stockReconciledAt && movement.feedingDate <= businessDay(meal.stockReconciledAt)) continue;
    const sourceKey = `${movement.id}:${horse.id}`;
    if (s.inventoryTransactions.some(t => t.reversalSources?.includes(sourceKey))) continue;
    const amount = (movement.breakdown || []).filter((b: Row) => b.horseId === horse.id).reduce((n: number, b: Row) => n + b.amount, 0);
    if (!amount) continue;
    const itemKind = movement.itemKind || meal?.itemKind || "feed";
    const group = JSON.stringify([movement.mealTypeId,itemKind]);
    const total = totals.get(group) || { mealId:movement.mealTypeId, itemKind, amount: 0, sourceIds: [] as string[], portions: [] as FeedPortion[], uncosted: 0 };
    for(const part of (movement.breakdown || []).filter((b:Row)=>b.horseId===horse.id)) {
      total.portions.push(...(part.batchPortions || []));
      total.uncosted+=Number(part.uncostedQuantity||0)-(part.batchPortions||[]).filter((p:FeedPortion)=>p.unvalued).reduce((n:number,p:FeedPortion)=>n+p.quantity,0);
    }
    total.amount += amount; total.sourceIds.push(sourceKey); totals.set(group, total);
    // وتسوية سعرها في شهر مفتوح تزول معها؛ كانت تترك فرقًا بالموجب في شهرها وبالسالب في شهر التسوية (الدفتر المستقل).
    for (const t of corrections) foldUse(t, closed, requestId, x => x.id === sourceKey);
  }
  for (const total of totals.values()) {
    const id = total.mealId;
    const meal = s.mealTypes.find(m => m.id === id);
    if (!meal) continue;
    const beforeValue=stockCents(meal);
    const amount = stockPrecision(total.amount);
    meal.currentStock = stockPrecision(Number(meal.currentStock || 0) + amount);
    // Shortage portions priced at the latest purchase never held a real lot.
    const lotPortions=total.portions.filter(p=>p.batchId!==LAST_PRICE_LOT);
    const lastPrice=total.portions.filter(p=>p.batchId===LAST_PRICE_LOT);
    if(meal.feedBatches && lotPortions.length) meal.feedBatches=returnFeedPortions(meal.feedBatches,lotPortions);
    let shortageValuation: { portions: FeedPortion[]; valueCents: number } | undefined;
    if(meal.feedBatches) {
      const represented=stockPrecision(meal.feedBatches.reduce((n:number,b:any)=>n+b.remaining,0));
      const extra=stockPrecision(Math.max(0,meal.currentStock)-represented);
      const lastQuantity=lastPrice.reduce((n,p)=>n+p.quantity,0);
      const lastCents=lastPrice.reduce((n,p)=>n+p.valueCents,0);
      if(extra>0 && lastQuantity>0) {
        const valueCents=Math.round(lastCents*Math.min(1,extra/lastQuantity));
        meal.feedBatches.push({id:`reverse_${requestId}_${id}_${total.itemKind}`,receivedAt:now,quantity:extra,remaining:extra,valueCents,remainingCents:valueCents});
      } else if(extra>0)addUnvaluedStock(meal,`reverse_${requestId}_${id}_${total.itemKind}`,extra,now);
      else if(extra<0) {
        // الرصيد كان سالبًا (عجز): الكمية المعادة تسد العجز أولًا كما يفعل الشراء، فلا يبقى في
        // الدفعات إلا ما زاد عليه. تُسجل قيمة ما سد العجز في الحركة، ولا تُعاد تسعير الأيام المسجلة.
        const cover=takeFeedBatches(meal.feedBatches,-extra,now);
        meal.feedBatches=cover.batches;
        shortageValuation={portions:cover.portions,valueCents:cover.valueCents};
      }
      validateBatchBalance(meal);
    }
    const afterValue=stockCents(meal);
    s.inventoryTransactions.push({ stockDeltaCents:beforeValue==null || afterValue==null ? null : afterValue-beforeValue,id: `feeding_reverse_${requestId}_${id}_${total.itemKind}`, mealTypeId: id,
      itemKind:total.itemKind, mealName: meal.name, movementKind: "feeding_correction", type: "add", amount,
      balance: meal.currentStock, horseId: horse.id, reversalSources: total.sourceIds,
      ...(total.portions.length ? {batchPortions:total.portions} : {}),
      ...(shortageValuation ? {shortageValuation} : {}),
      reason, performedBy: "system", createdAt: now });
  }
}

/** إسطبلي (D-125، D-134): ما عاد إلى المخزون من تغذية الخيل بخروجه الأخير، لكل صنف. الاستعادة لا تصرفه من جديد (قد يكون صُرف لغيره بعده أو جُرد)، فيُطلب جرد الصنف. */
export function returnedByExit(s: Pick<State, "inventoryTransactions">, horse: Row) {
  const items = new Map<string, { name: string; unit: string; amount: number }>();
  for (const t of s.inventoryTransactions) {
    // حركات الخروج الأخير وحده، بمعرّف طلبه: لا وجبة تخطّاها الفريق قبله، ولا ما عاد بخروج سابق جُرد بعده.
    if (t.movementKind !== "feeding_correction" || t.horseId !== horse.id || !horse.exitDate || !horse.exitRequestId || !String(t.id).startsWith(`feeding_reverse_${horse.exitRequestId}_`)) continue;
    const source = s.inventoryTransactions.find((x) => x.movementKind === "feeding" && t.reversalSources?.[0]?.startsWith(x.id + ":"));
    if (!source) continue;
    const item = items.get(t.mealTypeId) || { name: String(t.mealName || ""), unit: String(source.unit || ""), amount: 0 };
    items.set(t.mealTypeId, { ...item, amount: stockPrecision(item.amount + Number(t.amount || 0)) });
  }
  return [...items.values()].filter((x) => x.amount > 0);
}
