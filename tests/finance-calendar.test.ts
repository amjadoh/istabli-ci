import test from "node:test";
import assert from "node:assert/strict";
import { emptyState } from "../functions/src/domain";
import { horseAccount } from "../functions/src/accounts";
import { collectionHistory } from "../functions/src/collection-history";

test("إسطبلي: رسم مارس لا يفقد فبراير يوم ٣١ ويبدأ أبريل في منتصف ليل الرياض", () => {
  const months = (instant: string) => collectionHistory(emptyState(), instant).map(x => x.m);
  assert.deepEqual(months("2026-03-31T20:59:59Z"), ["2025-10","2025-11","2025-12","2026-01","2026-02","2026-03"]);
  assert.deepEqual(months("2026-03-31T21:00:00Z"), ["2025-11","2025-12","2026-01","2026-02","2026-03","2026-04"]);
});

// D-106: يوم الخروج (10 مارس) ما ينحسب: مارس 9 أيام = 90.
test("إسطبلي: إيواء الأيام يبقى في كشف الخيل إذا خرج قبل يوم دورة الدخول", () => {
  const s = emptyState();
  const horse = {id:"h", status:"archived", previousStatus:"boarding", entryDate:"2026-01-15",
    dueDate:"2026-01-15", exitDate:"2026-03-10", billingPolicy:"per_day", boardingFee:310};
  s.horses.push(horse);
  const items = horseAccount(s,horse,"2026-03-31").items;
  assert.deepEqual(items.map(x => x.amount), [170,310,90]);
});
