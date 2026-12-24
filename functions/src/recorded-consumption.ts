import type { Row, State } from "./domain";
import { movementDay, portionCents } from "./stock-values";
import { businessDay } from "./dates";
import { accountingStart } from "./accounting-boundary";
import { settledEntries, type Entry } from "./settlement";
import { countedDifference, reversedPortions, unpricedUse } from "./unpriced-use";

/** قيمة في الشراء بلا أثر في المتوفر ولا في الصرف: كيسان ناقصان عند جرد 20 من شراء صُحّح إلى 22 بـ220 = 20.00، أو فرق السعر لما سدّ عجزًا سُجّل صرفه بآخر سعر
 *  (5 أكياس صُرفت بـ10 وسدّها شراء بـ12 = 10.00). به تتوازن: افتتاحي + مشتريات − مصروف ± فرق = متوفر. */
function unattributedCents(t: Row) {
  const c = t.batchCorrection, known = Number.isSafeInteger(t.stockDeltaCents);
  if (t.movementKind === "purchase") return t.shortageValuation && known ? Math.round(Number(t.total) * 100) - t.stockDeltaCents : 0;
  if (!c) return 0;
  if (!known) return Number(c.absorbedCents || 0);
  return Math.round(Number(t.correctedTotal) * 100) - Math.round(Number(t.previousTotal) * 100) - t.stockDeltaCents -
    ((c.changes || []) as Row[]).reduce((n, x) => n + x.valueCents - x.previousCents, 0);
}
/** إسطبلي (D-134، الحكم 1): قيود تكلفة صرف واحد (الحركة، أو «الحركة:الخيل»): في يومه بقيمته وقت الإقفال، وما صُحّح من شرائه بعده في يوم تسويته. الصرف نفسه يحمل قيمته بعد
 *  التصحيح. التسوية تُقرأ مرة واحدة لكل معرّف، ولو كان للصرف أكثر من جزء. */
export function costEntries(s: State) {
  const settled = new Map<string, Entry[]>();
  for (const { batchCorrection: c } of s.inventoryTransactions) for (const x of ((c?.changes || []) as Row[]).filter((x) => x.closedPeriod))
    settled.set(x.id, [...(settled.get(x.id) || []), { day: String(c.settlementDate), cents: x.valueCents - x.previousCents }]);
  const of = (id: string, day: string, now: number) => {
    const entries = settledEntries(day, now, settled.get(id));
    settled.delete(id);
    return entries;
  };
  return { of, any: settled.size > 0 };
}
/** حركات الصرف وحدها، بالهللة. تبقى المشتريات والخطة خارج الاستهلاك. */
export function recordedConsumption(s: State, month: string) {
  const start = accountingStart(s);
  const inPeriod = (date: string) => typeof date === "string" && date.startsWith(month) && date >= start;
  const reversed = reversedPortions(s), entries = costEntries(s);
  const inMonth = (id: string, day: string, now: number) => entries.of(id, day, now).filter((x) => inPeriod(x.day)).reduce((n, x) => n + x.cents, 0);
  const horseCents: Record<string, number> = Object.create(null);
  const byHorse: Record<string,{feed:number;supply:number}> = Object.create(null);
  function addHorse(id:string, kind:unknown, cents:number) {
    const row=byHorse[id] ||= {feed:0,supply:0};
    row[kind === "supply" ? "supply" : "feed"] += cents;
    horseCents[id]=(horseCents[id] || 0)+cents;
  }
  let manualCents = 0, countCents = 0, incomplete = false;
  for (const t of s.inventoryTransactions) {
    if (t.movementKind === "feeding" && (entries.any || inPeriod(t.feedingDate))) {
      for (const part of t.breakdown || []) {
        const id = t.id + ":" + part.horseId, gone = reversed.has(id);
        const cents = gone ? 0 : portionCents(part);
        if (!gone && inPeriod(t.feedingDate) && (!Number.isFinite(cents) || part.uncostedQuantity > 0 || (part.batchCostCents == null && !part.unitPrice))) incomplete = true;
        const value = Number.isFinite(cents) ? inMonth(id, t.feedingDate, cents) : 0;
        if (value) addHorse(part.horseId,t.itemKind,value);
      }
    }
    if (t.type === "remove" && (!t.movementKind || t.movementKind === "manual_issue")) {
      const day = businessDay(t.createdAt);
      manualCents += inMonth(t.id, day, Number(t.batchCostCents || 0));
      if (inPeriod(day) && (t.batchCostCents == null || t.uncostedQuantity > 0)) incomplete = true;
    }
    if (countedDifference(t) && t.delta && inPeriod(businessDay(t.createdAt))) {
      if (!Number.isSafeInteger(t.countCostCents) || t.countUnpriced) incomplete=true;
      if (Number.isSafeInteger(t.countCostCents)) countCents+=t.countCostCents;
    }
    // إسطبلي (مراجعة الجولة السادسة، حكم محمد): ما دُفع في الشراء أو تصحيحه ولم يدخل المتوفر ولا صرفًا منسوبًا هو فرق جرد، في شهر الشراء نفسه.
    // إسطبلي (D-134، البند 12): بيوم الرياض ككل حركة؛ كان يوم التسجيل بتوقيت UTC، فما سُجّل أول 3 ساعات من يوم بداية الحسابات يسقط.
    if (inPeriod(movementDay(t))) countCents += unattributedCents(t);
  }
  const horseFeed = Object.values(byHorse).reduce((n,h)=>n+h.feed,0)/100;
  const horseSupply = Object.values(byHorse).reduce((n,h)=>n+h.supply,0)/100;
  return {byHorse:{...byHorse},horseFeed,horseSupply,countDifference:countCents/100,feed: Object.values(horseCents).reduce((a,b) => a+b,0)/100, manual: manualCents/100, horseCents: {...horseCents}, incomplete,
    // إسطبلي (العطل 68): أسماء الأصناف التي صُرفت بلا سعر، لتذكرها الرسالة.
    ...(incomplete ? {unpriced: unpricedUse(s,month).map(({id,name})=>({id,name}))} : {})};
}
