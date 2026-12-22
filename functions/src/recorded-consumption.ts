import type { State } from "./domain";
import { businessDay } from "./dates";
import { accountingStart } from "./accounting-boundary";

/** حركات الصرف وحدها، بالهللة. تبقى المشتريات والخطة خارج الاستهلاك. */
export function recordedConsumption(s: State, month: string) {
  const start = accountingStart(s);
  const inPeriod = (date: string) => typeof date === "string" && date.startsWith(month) && date >= start;
  const reversed = new Set(s.inventoryTransactions.flatMap(t => t.reversalSources || []));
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
    // إسطبلي (العطل 4، ٢٢ ديسمبر): أول «تأكيد المتوفر» يفعّل الصرف التلقائي (feeding_activation)، ونقصه أو زيادته على رصيد موجود فرق جرد
    // كغيره: نزلت قيمة المخزون 15 ولم تظهر في التقرير. ويُستثنى إدخال رصيد افتتاحي لصنف لم يكن له متوفر: ليس فرقًا ولا ربحًا.
    const counted = t.movementKind === "reconciliation" ||
      (t.movementKind === "feeding_activation" && (Number(t.delta) < 0 || Number(t.previousBalance) > 0));
    if (counted && t.delta && inPeriod(businessDay(t.createdAt))) {
      if (!Number.isSafeInteger(t.countCostCents) || t.countUnpriced) incomplete=true;
      if (Number.isSafeInteger(t.countCostCents)) countCents+=t.countCostCents;
    }
    const correction = t.batchCorrection;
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
  return {byHorse:{...byHorse},horseFeed,horseSupply,countDifference:countCents/100,feed: Object.values(horseCents).reduce((a,b) => a+b,0)/100, manual: manualCents/100, horseCents: {...horseCents}, incomplete};
}
