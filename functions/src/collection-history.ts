import type { State } from "./domain";
import { businessDay } from "./dates";
import { monthReceipts } from "./receipt-cash";

/** الدفعات المستلمة في ستة أشهر، بقاعدة صفحة الدفعات نفسها (monthReceipts). `ownerId`: دفعات مالك واحد. */
export function collectionHistory(state: State, instant: string, ownerId?: string) {
  const [year, month] = businessDay(instant).split("-").map(Number);
  return Array.from({ length: 6 }, (_, i) => {
    const m = new Date(Date.UTC(year, month - 6 + i, 1)).toISOString().slice(0, 7);
    return { m, v: monthReceipts(state, m, ownerId).total };
  });
}
