import type { State } from "./domain";
import { businessDay } from "./dates";
import { receiptCash, visitorCash } from "./receipt-cash";
import { financialSummary } from "./finance";

export function collectionHistory(state: State, instant: string, ownerId?:string) {
  const [year, month] = businessDay(instant).split("-").map(Number);
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Date.UTC(year, month - 6 + i, 1));
    const m = d.toISOString().slice(0, 7);
    if (ownerId) {
      const cents=receiptCash(state).filter(r=>r.ownerId===ownerId && businessDay(r.collectedAt).startsWith(m))
        .reduce((sum,r)=>sum+Math.round(Number(r.amount)*100),0);
      return {m,v:cents/100};
    }
    return { m, v: Math.round((financialSummary(state, m).collected + visitorCash(state,m))*100)/100 };
  });
}
