// إسطبلي (T-091، متابعة نقل الملكية D-021، قرارات أمجد ٢١ ديسمبر G-07 وG-09):
//   G-07 «ينتقل اللي عليه بس، والمسدد يبقى عند القديم».  G-09 مقدّمة القديم «تبقى للقديم ويصفّيها مالك الإسطبل».
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, visibleState, type Actor, type State } from "../functions/src/domain";
import { horseAccount, accountRevision, ownerPeriodsOf, ALL_OWNERS } from "../functions/src/accounts";
import { needs } from "../functions/src/operate-needs";
import { accountingStartShift } from "../functions/src/accounting-start-shift";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const H = "t091_horse";
const at = (d: string) => d + "T09:00:00Z";
let seq = 0;
function stable(policy: string, timing = "end"): State {
  const s: State = emptyState();
  s.owners = [{ id: "o1", displayName: "فهد" }, { id: "o2", displayName: "سعد" }];
  return applyCommand(s, admin, { action: "horse.save", requestId: H, data: { name: "نجمة", ownerId: "o1", status: "boarding",
    entryDate: "2026-10-01", dueDate: "2026-10-01", boardingFee: 1000, billingPolicy: policy, paymentTiming: timing, feeding: [] } }, at("2026-10-01"));
}
const horse = (s: State) => s.horses.find((h) => h.id === H)!;
const transfer = (s: State, choice: string, day: string) => {
  const h = horse(s);
  return applyCommand(s, admin, { action: "horse.save", id: H, requestId: "t091_t" + ++seq, data: { name: h.name, ownerId: "o2", status: h.status,
    entryDate: h.entryDate, dueDate: h.dueDate, boardingFee: h.boardingFee, billingPolicy: h.billingPolicy, paymentTiming: h.paymentTiming, feeding: [],
    ownerTransfer: choice } }, at(day));
};
const pay = (s: State, amount: number, day: string) =>
  applyCommand(s, admin, { action: "income.pay", id: H, requestId: "t091_p" + ++seq, data: { paymentType: "partial", amount, paidAt: day,
    method: "cash", periods: [], expectedRevision: accountRevision(s, horse(s)) } }, at(day));
const view = (s: State, day: string, owner?: string) => {
  const a = horseAccount(s, horse(s), day, undefined, owner);
  return { lines: a.items.map((x) => [x.name, x.amount, x.remaining]), outstanding: a.outstanding, credit: a.credit };
};

test("G-09 «move» بالأيام: القديم سدّد نوفمبر كاملًا ثم انتقل الخيل 15 نوفمبر: ما دفعه عن 15–30 نوفمبر (533.33) يبقى مقدّمة له، والجديد عليه أيامه", () => {
  let s = pay(stable("per_day"), 2000, "2026-11-10");
  const whole = horseAccount(s, horse(s), "2026-11-30", undefined, ALL_OWNERS);
  s = transfer(s, "move", "2026-11-15");
  // القديم: أكتوبر 1,000 ونوفمبر حتى 14 (466.67) مسددة، والباقي 533.33 دفعة مقدّمة له يصفّيها مالك الإسطبل.
  assert.deepEqual(view(s, "2026-11-30", "o1"), { lines: [["إيواء 2026-10", 1000, 0], ["إيواء 2026-11", 466.67, 0]], outstanding: 0, credit: 533.33 });
  // الجديد: أيامه من 15 نوفمبر 533.33 عليه (كانت تختفي عنه لأن دفعة القديم تغطيها).
  assert.deepEqual(view(s, "2026-11-30"), { lines: [["إيواء 2026-11", 533.33, 533.33]], outstanding: 533.33, credit: 0 });
  // وكشف الخيل كله لم تتغير بنوده بالنقل.
  assert.deepEqual(horseAccount(s, horse(s), "2026-11-30", undefined, ALL_OWNERS).items.map((x) => [x.id, x.amount]), whole.items.map((x) => [x.id, x.amount]));
});

test("G-09 «move» يدفع أول الشهر: القديم سدّد ديسمبر مقدّمًا ثم انتقل الخيل 20 نوفمبر: ديسمبر على الجديد، ودفعة القديم مقدّمة له", () => {
  let s = stable("full_month", "start");
  s = pay(s, 3000, "2026-11-18");
  assert.equal(horseAccount(s, horse(s), "2026-11-18", "2026-12-31").items.find((x) => x.name === "إيواء 2026-12")?.paid, 1000, "ديسمبر مسدد مقدّمًا");
  s = transfer(s, "move", "2026-11-20");
  const old = horseAccount(s, horse(s), "2026-12-05", "2026-12-31", "o1"), next = horseAccount(s, horse(s), "2026-12-05", "2026-12-31");
  assert.deepEqual(old.items.map((x) => [x.name, x.amount, x.remaining]), [["إيواء 2026-10", 1000, 0], ["إيواء 2026-11", 1000, 0]]);
  assert.equal(old.credit, 1000);
  assert.deepEqual(next.items.map((x) => [x.name, x.amount, x.remaining]), [["إيواء 2026-12", 1000, 1000]]);
});

test("G-07 «move»: غير المسدد ينتقل والمسدد عن أيام القديم يبقى له (لم يتغير)", () => {
  let s = pay(stable("full_month"), 1000, "2026-11-10");
  s = transfer(s, "move", "2026-11-15");
  assert.deepEqual(view(s, "2026-11-30", "o1"), { lines: [["إيواء 2026-10", 1000, 0]], outstanding: 0, credit: 0 });
  assert.deepEqual(view(s, "2026-11-30"), { lines: [["إيواء 2026-11", 1000, 1000]], outstanding: 1000, credit: 0 });
});

test("متابعة النقل: معاينة إرجاع بداية الحسابات تحسب متأخر كل مالك بحصته بعد «keep»، لا كل الخيل على مالكه الحالي", () => {
  let s = applyCommand(emptyState(), admin, { action: "stable.setup", requestId: "t091_setup", data: { boardingDueTiming: "end", boardingBasis: "full_month", accountingStartMonth: "2026-10" } }, at("2026-12-02"));
  s = structuredClone(s);
  s.owners = [{ id: "o1", displayName: "فهد" }, { id: "o2", displayName: "سعد" }];
  s.horses = [{ id: H, name: "برق", ownerId: "o1", ownerName: "فهد", status: "boarding", entryDate: "2026-08-01", dueDate: "2026-08-01", boardingFee: 1000,
    billingPolicy: "full_month", paymentTiming: "end", feeding: [], boardingHistory: [{ month: "0000-00", fee: 1000, policy: "full_month" }] }];
  s = transfer(s, "keep", "2026-12-02");
  const late = (owner?: string) => horseAccount(s, horse(s), "2026-12-02", undefined, owner).items.filter((x) => x.dueDate < "2026-12-02").reduce((n, x) => n + x.remaining, 0);
  assert.deepEqual([late("o1"), late()], [2000, 0], "أكتوبر ونوفمبر بقيا على فهد");
  const shift = accountingStartShift(s, "2026-08", "2026-12-02");
  // أغسطس وسبتمبر لم يكونا في الكشف وقت النقل، فيقعان على المالك الحالي (سعد): قبل 0 وبعد 2,000. كان: «قبل 2,000 وبعد 4,000» على سعد.
  assert.deepEqual(shift.owners, [{ ownerId: "o2", ownerName: "سعد", before: 0, after: 2000, extra: 2000 }]);
  assert.equal(shift.total, 2000);
});

const newOwner: Actor = { uid: "u2", role: "owner", displayName: "سعد", ownerRecordId: "o2" };
const staffMember: Actor = { uid: "st", role: "employee", displayName: "سالم" };

test("T-091 خصوصية: فترات المالك القديم (اسمه ومعرّفه وحصصه) خارج وثيقة الخيل، والمالك الجديد لا يقرؤها ويبقى كشفه صحيحًا", () => {
  for (const [policy, choice] of [["per_day", "keep"], ["full_month", "keep"], ["per_day", "move"], ["full_month", "move"]] as const) {
    let s = pay(stable(policy), 1300, "2026-11-10");
    s = transfer(s, choice, "2026-11-15");
    const doc = JSON.stringify(horse(s));
    assert.ok(!doc.includes("o1") && !doc.includes("فهد"), `وثيقة الخيل بلا بيانات المالك القديم (${policy} ${choice})`);
    assert.equal(horse(s).ownerPeriods, undefined);
    assert.deepEqual(s.ownerPeriods.map((x) => [x.id, x.periods.map((p: any) => p.ownerId)]), [[H, ["o1"]]]);
    // ما يقرؤه المالك الجديد (خيله ودفعاته، بلا مجموعة الفترات): كشفه = كشف الخادم للمالك الحالي بالهللة.
    const mine = visibleState(s, newOwner);
    assert.deepEqual(mine.ownerPeriods, []);
    const lines = (st: State) => horseAccount(st, st.horses[0], "2026-12-15").items.map((x) => [x.id, x.amount, x.remaining]);
    assert.deepEqual(lines(mine), lines(s), `${policy} ${choice}`);
    assert.equal(accountRevision(mine, mine.horses[0]), accountRevision({ ...s, income: mine.income }, horse(s)));
    // الإدارة والموظف يقرؤونها (المتابعة ودفعة المالك السابق).
    assert.equal(visibleState(s, admin).ownerPeriods.length, 1);
    assert.equal(visibleState(s, staffMember).ownerPeriods.length, 1);
  }
});

test("T-091 خصوصية: وثيقة خيل قديمة عليها ownerPeriods تُنقل للمجموعة عند أول نقل ملكية، والخيل العائد لمالكه الأول بلا ملخص عن نفسه", () => {
  let s = transfer(stable("full_month"), "keep", "2026-11-15");
  // شكل قديم: الفترات على وثيقة الخيل.
  const legacy = structuredClone(s);
  legacy.horses[0].ownerPeriods = legacy.ownerPeriods[0].periods;
  legacy.ownerPeriods = [];
  assert.deepEqual(horseAccount(legacy, horse(legacy), "2026-12-15", undefined, "o1").outstanding, horseAccount(s, horse(s), "2026-12-15", undefined, "o1").outstanding);
  const h = horse(legacy);
  const back = applyCommand(legacy, admin, { action: "horse.save", id: H, requestId: "t091_back", data: { name: h.name, ownerId: "o1", status: h.status,
    entryDate: h.entryDate, dueDate: h.dueDate, boardingFee: h.boardingFee, billingPolicy: h.billingPolicy, paymentTiming: h.paymentTiming, feeding: [],
    ownerTransfer: "keep" } }, at("2026-12-20"));
  assert.equal(horse(back).ownerPeriods, undefined);
  assert.deepEqual(ownerPeriodsOf(back, horse(back)).map((p) => p.ownerId), ["o1", "o2"]);
  assert.ok(!JSON.stringify(horse(back).priorOwnerShares || {}).includes("o2"));
});

test("T-091: كل أمر يقرأ الخيل يقرأ معه فترات الملاك السابقين", () => {
  for (const [action, names] of Object.entries(needs)) if (names.includes("horses")) assert.ok(names.includes("ownerPeriods"), action);
});
