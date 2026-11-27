import type { State } from "./domain";
import { businessDay } from "./dates";
import { financialSummary } from "./finance";

export function collectionHistory(state: State, instant: string) {
  const [year, month] = businessDay(instant).split("-").map(Number);
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Date.UTC(year, month - 6 + i, 1));
    const m = d.toISOString().slice(0, 7);
    return { m, v: financialSummary(state, m).collected };
  });
}
