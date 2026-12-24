import type { Row, State } from "./domain";
import { movementPeriod } from "./stock-values";
import { businessDay } from "./dates";
import { accountingStart } from "./accounting-boundary";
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
/** حركات الصرف وحدها، بالهللة. تبقى المشتريات والخطة خارج الاستهلاك. */
export function recordedConsumption(s: State, month: string) {
  const start = accountingStart(s);
  const inPeriod = (date: string) => typeof date === "string" && date.startsWith(month) && date >= start;
  const reversed = reversedPortions(s);
  const horseCents: Record<string, number> = Object.create(null);
  const byHorse: Record<string,{feed:number;supply:number}> = Object.create(null);
  function addHorse(id:string, kind:unknown, cents:number) {
    const row=byHorse[id] ||= {feed:0,supply:0};
    row[kind === "supply" ? "supply" : "feed"] += cents;
    horseCents[id]=(horseCents[id] || 0)+cents;
  }
  let manualCents = 0, countCents = 0, incomplete = false;
  for (const t of s.inventoryTransactions) {
    if (t.movementKind === "feeding" && inPeriod(t.feedingDate)) {
      for (const part of t.breakdown || []) {
        if (reversed.has(t.id + ":" + part.horseId)) continue;
        const cents = part.batchCostCents ?? Math.round(Number(part.amount) * Number(part.unitPrice) * 100);
        if (!Number.isFinite(cents) || part.uncostedQuantity > 0 || (part.batchCostCents == null && !part.unitPrice)) incomplete = true;
        if (Number.isFinite(cents)) addHorse(part.horseId,t.itemKind,cents);
      }
    }
    if (t.type === "remove" && inPeriod(businessDay(t.createdAt)) && (!t.movementKind || t.movementKind === "manual_issue")) {
      manualCents += Number(t.batchCostCents || 0);
      if (t.batchCostCents == null || t.uncostedQuantity > 0) incomplete = true;
    }
    if (countedDifference(t) && t.delta && inPeriod(businessDay(t.createdAt))) {
      if (!Number.isSafeInteger(t.countCostCents) || t.countUnpriced) incomplete=true;
      if (Number.isSafeInteger(t.countCostCents)) countCents+=t.countCostCents;
    }
    const correction = t.batchCorrection;
    // إسطبلي (مراجعة الجولة السادسة، حكم محمد): ما دُفع في الشراء أو تصحيحه ولم يدخل المتوفر ولا صرفًا منسوبًا هو فرق جرد، في شهر الشراء نفسه.
    if (movementPeriod(t) === month && String(t.createdAt).slice(0, 10) >= start) countCents += unattributedCents(t);
    if (correction && inPeriod(correction.settlementDate))
      for (const change of correction.changes || []) {
        if (!change.closedPeriod) continue;
        const delta = change.valueCents - change.previousCents;
        if (change.manualIssueId) manualCents += delta;
        else if (change.horseId) addHorse(change.horseId,change.itemKind,delta);
      }
  }
  const horseFeed = Object.values(byHorse).reduce((n,h)=>n+h.feed,0)/100;
  const horseSupply = Object.values(byHorse).reduce((n,h)=>n+h.supply,0)/100;
  return {byHorse:{...byHorse},horseFeed,horseSupply,countDifference:countCents/100,feed: Object.values(horseCents).reduce((a,b) => a+b,0)/100, manual: manualCents/100, horseCents: {...horseCents}, incomplete,
    // إسطبلي (العطل 68): أسماء الأصناف التي صُرفت بلا سعر، لتذكرها الرسالة.
    ...(incomplete ? {unpriced: unpricedUse(s,month).map(({id,name})=>({id,name}))} : {})};
}
