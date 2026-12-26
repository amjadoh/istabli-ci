// أجزاء الشاشة التي تحيط بالنماذج في App.tsx، من ملفاتها: نموذج «مصروف على الخيل»، وما يُعرض لأمر كان محفوظًا (T-157). App نفسه لا يُرسم في الاختبار؛ وتطابقه معها في send-layer-structure.test.ts.
import type { Row, State } from "../functions/src/domain";
import { ownerOnDate } from "../functions/src/owner-transfer";
import { horseExpenseFields, horseExpenseOwners, horseExpensePayload, horseExpenseValues } from "../src/app-rules";
import { openedOwners } from "../src/ownership-pin";
import { savedFrom, savedFromError, SavedRecord, similarAsk } from "../src/saved-record";
export { savedFrom, savedFromError, SavedRecord };
export function horseExpenseForm(h: Row, opened: State, live: () => State, execute: (c: any) => Promise<any>) {
  const horse = () => live().horses.find((x) => x.id === h.id)!, previous = (day: string) => ownerOnDate(live(), horse(), day)?.name || "";
  return { title: "مصروف", requestId: crypto.randomUUID(), fields: horseExpenseFields(h, previous, () => String(horse().ownerName || "")), values: { ...horseExpenseValues("2026-12-10") },
    owners: { opened: openedOwners(opened), on: horseExpenseOwners(h.id) },
    ask: (v: any, requestId: string) => similarAsk(live(), { kind: "expense", name: v.name, cost: v.cost, day: String(v.incurredAt || ""), horseIds: [h.id] }, requestId),
    submit: (d: any, { requestId, ownership }: any) => execute({ action: "expense.save", data: { ...horseExpensePayload(h.id, d, previous), ownership }, requestId }) };
}
