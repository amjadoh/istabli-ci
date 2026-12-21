import type { State } from "./domain";
import { businessDay } from "./dates";
import { accountingStart } from "./accounting-boundary";

/** حركات الصرف وحدها، بالهللة. تبقى المشتريات والخطة خارج الاستهلاك. */
export function recordedConsumption(s: State, month: string) {
  const start = accountingStart(s);
  const inPeriod = (date: string) => typeof date === "string" && date.startsWith(month) && date >= start;
  const reversed = new Set(s.inventoryTransactions.flatMap(t => t.reversalSources || []));
  const horseCents: Record<string, number> = Object.create(null);
  let manualCents = 0, incomplete = false;
  for (const t of s.inventoryTransactions) {
    if (t.movementKind === "feeding" && inPeriod(t.feedingDate)) {
      for (const part of t.breakdown || []) {
        if (reversed.has(t.id + ":" + part.horseId)) continue;
        const cents = part.batchCostCents ?? Math.round(Number(part.amount) * Number(part.unitPrice) * 100);
        if (!Number.isFinite(cents) || part.uncostedQuantity > 0 || (part.batchCostCents == null && !part.unitPrice)) incomplete = true;
        if (Number.isFinite(cents)) horseCents[part.horseId] = (horseCents[part.horseId] || 0) + cents;
      }
    }
    if (t.type === "remove" && inPeriod(businessDay(t.createdAt)) && (!t.movementKind || t.movementKind === "manual_issue")) {
      manualCents += Number(t.batchCostCents || 0);
      if (t.batchCostCents == null || t.uncostedQuantity > 0) incomplete = true;
    }
    const correction = t.batchCorrection;
    if (correction && inPeriod(correction.settlementDate))
      for (const change of correction.changes || []) {
        if (!change.closedPeriod) continue;
        const delta = change.valueCents - change.previousCents;
        if (change.manualIssueId) manualCents += delta;
        else if (change.horseId) horseCents[change.horseId] = (horseCents[change.horseId] || 0) + delta;
      }
  }
  return {feed: Object.values(horseCents).reduce((a,b) => a+b,0)/100, manual: manualCents/100, horseCents: {...horseCents}, incomplete};
}
