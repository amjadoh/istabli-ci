// إسطبلي (D-021، مراجعة عدائية لنقل الملكية، 21 ديس): حالات انكسرت في الفرع agent/owner-transfer-work، وخصائص fast-check:
// مجموع ما على كل الملاك (الحالي والسابقين) = كشف الخيل كله، في أي تاريخ نقل وأي خيار، ولو بنقلين متتاليين.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as fc from "fast-check";
import { applyCommand, emptyState, visibleState, type Actor, type State } from "../functions/src/domain";
import { horseAccount, accountRevision, ALL_OWNERS, ownerPeriodsOf } from "../functions/src/accounts";
import { transferredAccounts } from "../src/transferred-horses";
import { ownerReceivablesToDate } from "../functions/src/home-summary";
import { operationalFollowUp } from "../functions/src/follow-up";
import { monthlyOverview } from "../functions/src/monthly-overview";
import { ownerChangeWarning } from "../src/billing-start";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const ownerA: Actor = { uid: "u1", role: "owner", displayName: "فهد", ownerRecordId: "o1" };
const H = "d021r_horse";
const at = (d: string) => d + "T09:00:00Z";
let seq = 0;

function stable(policy = "full_month"): State {
  let s: State = emptyState();
  s.owners = [{ id: "o1", displayName: "فهد" }, { id: "o2", displayName: "سعد" }, { id: "o3", displayName: "خالد" }];
  s = applyCommand(s, admin, { action: "horse.save", requestId: H, data: { name: "نجمة", ownerId: "o1", status: "boarding",
    entryDate: "2026-10-01", dueDate: "2026-10-01", boardingFee: 1000, billingPolicy: policy, paymentTiming: "end", feeding: [] } }, at("2026-10-01"));
  return s;
}
const horse = (s: State) => s.horses.find((h) => h.id === H)!;
const moveTo = (s: State, ownerId: string, day: string, choice?: string) => {
  const h = horse(s);
  return applyCommand(s, admin, { action: "horse.save", id: H, requestId: "d021r_t" + ++seq, data: { name: h.name, ownerId, status: h.status,
    entryDate: h.entryDate, dueDate: h.dueDate, boardingFee: h.boardingFee, billingPolicy: h.billingPolicy, paymentTiming: h.paymentTiming,
    feeding: [], ...(choice ? { ownerTransfer: choice } : {}) } }, at(day));
};
const pay = (s: State, amount: number, day: string, payerId?: string) =>
  applyCommand(s, admin, { action: "income.pay", id: H, requestId: "d021r_p" + ++seq, data: { paymentType: "partial", amount, paidAt: day,
    method: "cash", periods: [], expectedRevision: accountRevision(s, horse(s)), ...(payerId ? { payerId } : {}) } }, at(day));
const HORIZON = "2027-02-28";
const view = (s: State, day: string, owner?: string) => horseAccount(s, horse(s), day, HORIZON, owner);
const cents = (n: number) => Math.round(n * 100);
const lines = (s: State, day: string, owner?: string) => view(s, day, owner).items.map((x) => [x.name, x.amount]);
/** مجموع المبالغ في كشف كل مالك (الحالي وكل سابق) مقابل كشف الخيل كله. */
function ownersVsWhole(s: State, day: string) {
  const h = horse(s);
  const owners = [String(h.ownerId), ...new Set(ownerPeriodsOf(s, h).map((p) => String(p.ownerId)).filter((x) => x !== String(h.ownerId)))];
  const charged = (owner?: string) => view(s, day, owner).items.reduce((n, x) => n + cents(x.amount), 0);
  return { owners: owners.reduce((n, o) => n + charged(o === String(h.ownerId) ? undefined : o), 0), whole: charged(ALL_OWNERS) };
}

test("مراجعة D-021: مصروف قبل النقل انحذف بعد «keep»: ما يبقى على المالك القديم (كان يبقى بمبلغه المحفوظ 300)", () => {
  let s = stable();
  s.expenses.push({ id: "d021r_vet", name: "بيطري", frequency: "once", allocations: { [H]: 300 }, incurredAt: "2026-11-10", createdAt: at("2026-11-10") });
  s = moveTo(s, "o2", "2026-11-15", "keep");
  assert.deepEqual(lines(s, "2026-11-20", "o1").map((x) => x[0]).sort(), ["إيواء 2026-10", "إيواء 2026-11", "بيطري"]);
  s.expenses = s.expenses.filter((e) => e.id !== "d021r_vet");
  assert.equal(view(s, "2026-11-20", "o1").outstanding, 2000);
  const sums = ownersVsWhole(s, "2026-11-20");
  assert.equal(sums.owners, sums.whole);
});

test("مراجعة D-021: مصروف نقص بعد «keep» (300 ← 100): القديم عليه 100 بس، والمجموع = كشف الخيل", () => {
  let s = stable();
  s.expenses.push({ id: "d021r_vet", name: "بيطري", frequency: "once", allocations: { [H]: 300 }, incurredAt: "2026-11-10", createdAt: at("2026-11-10") });
  s = moveTo(s, "o2", "2026-11-15", "keep");
  s.expenses.find((e) => e.id === "d021r_vet")!.allocations = { [H]: 100 };
  assert.deepEqual(lines(s, "2026-11-20", "o1").find((x) => x[0] === "بيطري"), ["بيطري", 100]);
  const sums = ownersVsWhole(s, "2026-11-20");
  assert.equal(sums.owners, sums.whole);
});

test("مراجعة D-021: نقلين بالأيام في نفس الشهر (أ←ب 15 نوفمبر، ب←ج 20 نوفمبر، «keep»): كل واحد أيامه", () => {
  let s = moveTo(stable("per_day"), "o2", "2026-11-15", "keep");
  s = moveTo(s, "o3", "2026-11-20", "keep");
  const nov = (owner?: string) => view(s, "2026-11-25", owner).items.find((x) => x.name === "إيواء 2026-11")?.amount ?? 0;
  // أ: 1-14 نوفمبر = 466.67. ب: 15-19 = 633.33 - 466.67 = 166.66. ج: 20-30 = 366.67.
  assert.equal(nov("o1"), 466.67);
  assert.equal(nov("o2"), 166.66);
  assert.equal(nov(), 366.67);
});

test("مراجعة D-021: الخيل رجع لمالكه الأول (أ←ب←أ): ما يطلع له «خيل منتقل» بمبلغ قديم فوق كشف الخيل", () => {
  let s = moveTo(stable(), "o2", "2026-11-15", "keep");
  s = moveTo(s, "o1", "2026-11-20", "keep");
  const mine = visibleState(s, ownerA);
  assert.deepEqual(mine.horses.map((h) => h.id), [H]);
  assert.deepEqual(transferredAccounts(mine, "o1"), []);
  assert.equal(horseAccount(s, horse(s), "2026-11-20").outstanding, 2000);
});

test("مراجعة D-021: بعد «keep» المبلغ اللي على المالك القديم يطلع في كل شاشات المستحقات بنفس الرقم (كانت المتابعة والنظرة الشهرية 0)", () => {
  const s = moveTo(stable(), "o2", "2026-11-15", "keep");
  const day = "2026-12-05";
  assert.equal(ownerReceivablesToDate(s, day).outstanding, 2000);
  const follow = operationalFollowUp(s, day);
  assert.equal(follow.forecast.receivables.priorMonthArrears, 2000);
  assert.deepEqual(follow.collections.overdue.map((r) => [r.ownerId, r.ownerName, r.amount]), [["o1", "فهد", 2000]]);
  assert.equal(monthlyOverview(s, "2026-12", day).oldOwner, 2000);
});

test("مراجعة T-036: تنبيه «keep» يعرض اللي يبقى على القديم فعلًا (بالأيام 1,466.67، ونقل أول الشهر 1,000)، مو كل المتبقي 2,000", () => {
  const perDay = stable("per_day");
  assert.match(ownerChangeWarning(perDay, { ...horse(perDay), ownerId: "o2", ownerTransfer: "keep" }, "2026-11-15", "admin"), /يبقى على فهد: المتبقي 1,466\.67 ر\.س/);
  const full = stable();
  assert.match(ownerChangeWarning(full, { ...horse(full), ownerId: "o2", ownerTransfer: "keep" }, "2026-11-01", "admin"), /يبقى على فهد: المتبقي 1,000\.00 ر\.س/);
  assert.match(ownerChangeWarning(full, { ...horse(full), ownerId: "o2", ownerTransfer: "keep" }, "2026-11-15", "admin"), /يبقى على فهد: المتبقي 2,000\.00 ر\.س/);
});

const dayIn = fc.integer({ min: 0, max: 85 }).map((n) => new Date(Date.parse("2026-10-02T00:00:00Z") + n * 86400000).toISOString().slice(0, 10));
test("خاصية D-021: أي تاريخ نقل وأي خيار وأي طريقة احتساب (ولو نقلين): مجموع الملاك = كشف الخيل، وكشف الخيل ما تغيّر بالنقل", async () => {
  await fc.assert(fc.property(
    fc.constantFrom("full_month", "per_day"), fc.constantFrom("move", "keep"), fc.constantFrom("move", "keep"),
    dayIn, fc.option(dayIn, { nil: undefined }), fc.integer({ min: 0, max: 2500 }), fc.integer({ min: 0, max: 1500 }),
    (policy, c1, c2, d1, d2raw, prepay, laterPay) => {
      let s = stable(policy);
      const payDay = "2026-10-01" < d1 ? d1 : "2026-10-02";
      if (prepay) s = pay(s, prepay, payDay);
      const before = horseAccount(s, horse(s), "2027-01-15", HORIZON, ALL_OWNERS).items.map((x) => [x.id, x.amount]);
      s = moveTo(s, "o2", d1, c1);
      if (laterPay && ownerPeriodsOf(s, horse(s)).some((p) => p.ownerId === "o1")) {
        // إسطبلي (D-131، الحكم 3 في الجولة السادسة): المالك السابق يدفع حتى دينه، وما زاد يرفضه الخادم (كانت الدفعة كلها تُقبل).
        const owed = horseAccount(s, horse(s), d1, undefined, "o1").outstanding;
        if (laterPay > owed) assert.throws(() => pay(s, laterPay, d1, "o1"), /يتجاوز متبقي المالك السابق/);
        if (Math.min(laterPay, owed) > 0) s = pay(s, Math.min(laterPay, owed), d1, "o1");
      }
      if (d2raw && d2raw > d1) s = moveTo(s, "o3", d2raw, c2);
      const after = horseAccount(s, horse(s), "2027-01-15", HORIZON, ALL_OWNERS).items.map((x) => [x.id, x.amount]);
      assert.deepEqual(after, before, "كشف الخيل كله (الإيراد) ما يتغيّر بالنقل");
      const sums = ownersVsWhole(s, "2027-01-15");
      assert.equal(sums.owners, sums.whole, `${policy} ${c1}@${d1} ${c2}@${d2raw}`);
      // الدفعات كلها محسوبة مرة وحدة: مجموع دفعات الملاك = دفعات الخيل.
      const h = horse(s);
      const owners = [undefined, ...new Set(ownerPeriodsOf(s, h).map((p) => String(p.ownerId)).filter((x) => x !== String(h.ownerId)))];
      assert.equal(owners.reduce((n, o) => n + cents(view(s, "2027-01-15", o).paid), 0), cents(view(s, "2027-01-15", ALL_OWNERS).paid));
    }), { numRuns: 60, seed: 21 });
});
