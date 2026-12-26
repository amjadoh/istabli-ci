// إسطبلي (D-126، تطبيق D-013 وD-124 ونص أمجد «تحسب متى ما تقدم الخدمه»): نقل ملكية خيل بخيار «يبقى على القديم» في إسطبل يحسب بالأيام:
// الخدمة الشهرية تتقسم بالأيام مثل الإيواء، ومجموع المالكين = الشهر بالهللة. و«الشهر كاملًا» يبقى على G-08 (شهر النقل كله على القديم).
import { test } from "node:test";
import assert from "node:assert/strict";
import * as fc from "fast-check";
import { emptyState, type Actor, type State } from "../functions/src/domain";
import { applyNow as applyCommand } from "./ownership";
import { accountRevision, horseAccount, ALL_OWNERS } from "../functions/src/accounts";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const cents = (n: number) => Math.round(n * 100);
let seq = 0;
const run = (s: State, action: string, data: any, day: string, id?: string) =>
  applyCommand(s, admin, { action, ...(id ? { id } : {}), requestId: "tsd_run_" + ++seq, data }, day + "T09:00:00Z");
function stable(policy: string, price: number, start = "2026-12-01") {
  let s: State = emptyState();
  s.owners = [{ id: "fahd", displayName: "فهد" }, { id: "saad", displayName: "سعد" }, { id: "nasser", displayName: "ناصر" }];
  s = applyCommand(s, admin, { action: "horse.save", requestId: "rih_horse", data: { name: "ريح", ownerId: "fahd", status: "boarding", entryDate: "2026-12-01",
    dueDate: "2026-12-01", boardingFee: 3100, billingPolicy: policy, paymentTiming: "end", feeding: [] } }, "2026-12-01T06:00:00Z");
  s = applyCommand(s, admin, { action: "service.save", requestId: "walk_service", data: { kind: "horse", name: "تمشية", billing: "monthly", price } }, "2026-12-01T06:00:00Z");
  return run(s, "horse.services.save", { services: [{ serviceId: "walk_service", price, startDate: start }] }, "2026-12-01", "rih_horse");
}
const move = (s: State, ownerId: string, day: string, ownerTransfer = "keep") => {
  const h = s.horses[0];
  return run(s, "horse.save", { name: h.name, ownerId, status: h.status, entryDate: h.entryDate, dueDate: h.dueDate, boardingFee: h.boardingFee,
    billingPolicy: h.billingPolicy, paymentTiming: h.paymentTiming, feeding: [], ownerTransfer }, day, "rih_horse");
};
const amount = (s: State, kind: string, owner?: string) => horseAccount(s, s.horses[0], "2026-12-31", undefined, owner).items
  .filter((x) => x.kind === kind).reduce((n, x) => n + cents(x.amount), 0);

test("D-126: 620 بالأيام ونقل يوم 15: القديم 14 يومًا = 280.00 والجديد 17 يومًا = 340.00، مثل الإيواء", () => {
  const s = move(stable("per_day", 620), "saad", "2026-12-15");
  assert.deepEqual([amount(s, "service", "fahd"), amount(s, "service")], [28000, 34000]);
  assert.deepEqual([amount(s, "boarding", "fahd"), amount(s, "boarding")], [140000, 170000]);
  assert.equal(amount(s, "service", ALL_OWNERS), 62000);
});
test("D-126: خدمة بدأت يوم 10 ونقل يوم 15: القديم 5 أيام = 100.00 والجديد 17 = 340.00", () => {
  const s = move(stable("per_day", 620, "2026-12-10"), "saad", "2026-12-15");
  assert.deepEqual([amount(s, "service", "fahd"), amount(s, "service")], [10000, 34000]);
});
test("D-126: خدمة وقفت بعد النقل: القديم أيامه، والجديد أيامه إلى الإيقاف", () => {
  const s = run(move(stable("per_day", 620), "saad", "2026-12-15"), "horse.services.save", { services: [] }, "2026-12-20", "rih_horse");
  assert.deepEqual([amount(s, "service", "fahd"), amount(s, "service")], [28000, 10000]);
});
test("D-126: «الشهر كاملًا» كما هو (G-08): شهر النقل كله على القديم", () => {
  const s = move(stable("full_month", 620), "saad", "2026-12-15");
  assert.deepEqual([amount(s, "service", "fahd"), amount(s, "service")], [62000, 0]);
});
test("D-126 (مراجعة): رجع الخيل للمالك الأول في الشهر نفسه ثم نُقل لثالث: أيام كل مالك مرة واحدة", () => {
  // فهد 1-9 و20-24 = 14 يومًا، وسعد 10-19 = 10، وناصر 25-31 = 7. كانت أيام فهد الأولى تُحفظ مرتين فتنقص حصة ناصر.
  const s = move(move(move(stable("per_day", 620), "saad", "2026-12-10"), "fahd", "2026-12-20"), "nasser", "2026-12-25");
  assert.deepEqual(["fahd", "saad", "nasser"].map((o) => amount(s, "service", o)), [28000, 20000, 14000]);
  assert.deepEqual(["fahd", "saad", "nasser"].map((o) => amount(s, "boarding", o)), [140000, 100000, 70000]);
});
test("D-126 (مراجعة): بداية حسابات وسط الشهر: حصة القديم من بدايتها لا من دخول الخيل", () => {
  const before = stable("per_day", 620);
  before.settings = [{ id: "main", accountingStartDate: "2026-12-10" }];
  const s = move(before, "saad", "2026-12-15");
  assert.deepEqual([amount(s, "boarding", "fahd"), amount(s, "boarding")], [50000, 170000]);
  assert.deepEqual([amount(s, "service", "fahd"), amount(s, "service")], [10000, 34000]);
});
test("D-126 (مراجعة): «ينتقل» وخدمة الشهر مدفوعة: للقديم أيامه 280.00 والزايد مقدّمة له، والجديد عليه 340.00", () => {
  const before = stable("per_day", 620);
  const s = applyCommand(before, admin, { action: "income.pay", id: "rih_horse", requestId: "tsd_pay_full", data: { paymentType: "partial", amount: 3720, paidAt: "2026-12-14",
    method: "cash", periods: ["2026-12"], allowAdvance: true, expectedRevision: accountRevision(before, before.horses[0]) } }, "2026-12-14T09:00:00Z");
  const after = move(s, "saad", "2026-12-15", "move");
  assert.deepEqual([amount(after, "service", "fahd"), amount(after, "service")], [28000, 34000]);
  assert.equal(cents(horseAccount(after, after.horses[0], "2026-12-31", undefined, "fahd").credit), 34000 + 170000);
});
test("خاصية D-126: أي سعر ويوم بدء ونقلين: مجموع الملاك = الشهر بالهللة، وحصة القديم بأيامه", async () => {
  const day = (n: number) => "2026-12-" + String(n).padStart(2, "0");
  await fc.assert(fc.property(fc.integer({ min: 1, max: 200000 }), fc.integer({ min: 1, max: 31 }), fc.integer({ min: 2, max: 30 }), fc.integer({ min: 1, max: 31 }),
    (price, start, first, gap) => {
      const before = stable("per_day", price / 100, day(start)), second = Math.min(31, first + gap);
      const s = move(move(before, "saad", day(first)), "nasser", day(second));
      const all = ["fahd", "saad", "nasser"].map((o) => amount(s, "service", o));
      assert.equal(all.reduce((n, x) => n + x, 0), amount(before, "service"), "لا هللة ضايعة ولا مكررة");
      assert.equal(all[0], Math.round(price * Math.max(0, first - start) / 31));
      assert.ok(all.every((x) => x >= 0));
    }), { numRuns: 60 });
});
