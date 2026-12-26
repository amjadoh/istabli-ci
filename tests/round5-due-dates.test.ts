// إسطبلي (الجولة الخامسة، البندان 21 و22، D-129): موعد حصة المالك الجديد بعد «يبقى» يوم النقل، وموعد خدمة وقفت ثم رجعت لكل فترة.
// وسام باليد (ديسمبر 31 يومًا، مقدّم أول الشهر): إيواء 3,100 وتمشية 620. نقل 22/12: فهد 21 يومًا = 2,100 + 420 = 2,520، وسعد 10 أيام = 1,000 + 200 = 1,200.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as fc from "fast-check";
import { emptyState, visibleState, type Actor, type Row, type State } from "../functions/src/domain";
import { applyNow as applyCommand } from "./ownership";
import { accountRevision, ALL_OWNERS, horseAccount } from "../functions/src/accounts";
import { migrateOwnerPeriods } from "../functions/src/owner-transfer";
import { ownerReceivablesToDate } from "../functions/src/home-summary";
import { financialSummary } from "../functions/src/finance";
import { horseMonthBalance, horseStatement } from "../src/owner-statement";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const ownerActor = (id: string): Actor => ({ uid: "u_" + id, role: "owner", displayName: id, ownerRecordId: id });
const H = "wisam_horse", cents = (n: number) => Math.round(n * 100), d = (n: number) => "2026-12-" + String(n).padStart(2, "0");
let seq = 0;
const run = (s: State, action: string, data: any, day: string, id: string | undefined = H) =>
  applyCommand(s, admin, { action, ...(id ? { id } : {}), requestId: "r5d_" + String(++seq).padStart(5, "0"), data }, day + "T09:00:00Z");
function wisam({ policy = "per_day", timing = "start", fee = 3100, price = 620, from = "2026-12-01" } = {}): State {
  let s: State = { ...emptyState(), owners: [{ id: "fahd", displayName: "فهد" }, { id: "saad", displayName: "سعد" }, { id: "nasser", displayName: "ناصر" }] as any };
  s = applyCommand(s, admin, { action: "horse.save", requestId: H, data: { name: "وسام", ownerId: "fahd", status: "boarding", entryDate: from, dueDate: from, boardingFee: fee,
    billingPolicy: policy, paymentTiming: timing, feeding: [] } }, from + "T06:00:00Z");
  s = run(s, "service.save", { kind: "horse", name: "تمشية", billing: "monthly", price: price || 1 }, from, undefined);
  return price ? walk(s, from, price) : s;
}
const walkId = (s: State) => s.services.find((x) => x.name === "تمشية")!.id;
const walk = (s: State, day: string, price = 620) => run(s, "horse.services.save", { services: [{ serviceId: walkId(s), price, startDate: day }] }, day);
const stop = (s: State, day: string) => run(s, "horse.services.save", { services: [] }, day);
const move = (s: State, ownerId: string, day: string, ownerTransfer = "keep") => {
  const h = s.horses[0];
  return run(s, "horse.save", { name: h.name, ownerId, status: h.status, entryDate: h.entryDate, dueDate: h.dueDate, boardingFee: h.boardingFee, billingPolicy: h.billingPolicy,
    paymentTiming: h.paymentTiming, feeding: [], ownerTransfer }, day);
};
const pay = (s: State, amount: number, day: string, extra = {}) => run(s, "income.pay", { paymentType: "partial", periods: [], amount, paidAt: day, method: "cash",
  expectedRevision: accountRevision(s, s.horses[0]), ...extra }, day);
const items = (s: State, day: string, owner?: string) => horseAccount(s, s.horses[0], day, undefined, owner).items;
const dues = (s: State, day: string, owner?: string) => items(s, day, owner).map((x) => [x.kind, x.amount, x.dueDate]);

test("21: وسام «يبقى» 22/12: على سعد 1,200.00 موعدها 22/12 فلا تكون متأخرة يومها، وعلى فهد 2,520.00 بموعدها 1/12", () => {
  const s = move(wisam(), "saad", d(22));
  assert.deepEqual(dues(s, d(22), "fahd"), [["boarding", 2100, d(1)], ["service", 420, d(1)]]);
  assert.deepEqual(dues(s, d(22)), [["boarding", 1000, d(22)], ["service", 200, d(22)]]);
  const statement = horseStatement(s, s.horses[0], d(22));
  assert.deepEqual([statement.late, statement.dueToday, statement.due, statement.monthCard.total], [0, 1200, 1200, 1200]);
  assert.equal(horseStatement(s, s.horses[0], d(23)).late, 1200, "متأخرة من اليوم التالي");
  const home = ownerReceivablesToDate(s, d(22));
  assert.deepEqual([home.outstanding, home.dueToday, home.lateOwners], [3720, 1200, [{ name: "فهد", amount: 2520 }]], "المجموع كما كان");
  // الشهر التالي بموعده المعتاد.
  assert.deepEqual(horseAccount(s, s.horses[0], d(22), "2027-01-31").items.filter((x) => x.dueDate > d(31)).map((x) => [x.kind, x.amount, x.dueDate]), [["boarding", 3100, "2027-01-01"], ["service", 620, "2027-01-01"]]);
});
test("21: المالك الجديد يرى الموعد نفسه من وثيقة خيله، بلا اسم القديم ولا معرّفه", () => {
  const s = move(wisam(), "saad", d(22)), mine = visibleState(s, ownerActor("saad"));
  assert.deepEqual(items(mine, d(22)), items(s, d(22)));
  assert.equal((mine as any).ownerPeriods?.length || 0, 0);
  assert.doesNotMatch(JSON.stringify(mine.horses), /fahd|فهد/);
});
test("21: خيل انتقل قبل القرار: أول أمر يقرؤه يكتب يوم استلام مالكه، فيطابق ما تراه الإدارة", () => {
  const s = move(wisam(), "saad", d(22)), legacy = structuredClone(s);
  delete legacy.horses[0].priorOwnerShares.dueFrom;
  assert.equal(horseStatement(visibleState(legacy, ownerActor("saad")), legacy.horses[0], d(22)).late, 1200, "القديم قبل أول أمر");
  migrateOwnerPeriods(legacy);
  assert.deepEqual(legacy.horses[0], s.horses[0]);
});
test("21: فهد ← سعد 10/12 ← فهد 22/12: حصة فهد الأولى بموعدها 1/12، وسعد 10/12، وحصته الثانية 22/12، والدفعة تبقى على بندها", () => {
  let s = move(move(wisam({ price: 0 }), "saad", d(10)), "fahd", d(22));
  assert.deepEqual(dues(s, d(22)), [["boarding", 900, d(1)], ["boarding", 1000, d(22)]]);
  assert.deepEqual(dues(s, d(22), "saad"), [["boarding", 1200, d(10)]]);
  assert.deepEqual(items(visibleState(s, ownerActor("fahd")), d(22)), items(s, d(22)));
  assert.equal(items(s, d(22))[0].id, "boarding_2026-12-01");
  assert.equal(items(s, d(22), ALL_OWNERS).length, 1, "كشف الخيل كله بند واحد");
  // دفع فهد 1,900 (900 + 1,000): البندان مسددان بلا دفعة مقدّمة، والإيراد والمجموع كما هما.
  s = pay(s, 1900, d(22));
  const a = horseAccount(s, s.horses[0], d(22));
  assert.deepEqual([a.outstanding, a.credit, a.items.map((x) => x.remaining)], [0, 0, [0, 0]]);
  assert.equal(financialSummary(s, "2026-12").expected, 3100);
  // ثم انتقل إلى ناصر 28/12: لا يوم مكرر ولا ضائع (9 + 6 فهد، 12 سعد، 4 ناصر).
  const last = move(s, "nasser", d(28));
  assert.deepEqual(["fahd", "saad", "nasser"].map((o) => items(last, d(28), o).reduce((n, x) => n + cents(x.amount), 0)), [150000, 120000, 40000]);
  assert.deepEqual(dues(last, d(28)), [["boarding", 400, d(28)]]);
  assert.equal(horseAccount(last, last.horses[0], d(28), undefined, "fahd").credit, 400, "ما دفعه عن أيام ناصر مقدّمة له (D-120)");
});
test("21: «ينتقل»: المبلغ ينتقل بموعده كما كان", () => {
  assert.deepEqual(dues(move(wisam({ price: 0 }), "saad", d(22), "move"), d(22)), [["boarding", 3100, d(1)]]);
});
test("22: 620 من 1/12 وقفت 22/12 ورجعت 25/12: 420.00 بموعدها 1/12 و140.00 موعدها 25/12، والمجموع 560.00", () => {
  const s = walk(stop(wisam({ fee: 0 }), d(22)), d(25)), rows = items(s, d(25)).filter((x) => x.kind === "service");
  assert.deepEqual(rows.map((x) => [x.amount, x.dueDate, x.served]), [[420, d(1), [{ from: d(1), to: d(21) }]], [140, d(25), [{ from: d(25), to: d(31) }]]]);
  assert.equal(rows[0].id, `service_${walkId(s)}_2026-12`);
  const at25 = horseStatement(s, s.horses[0], d(25));
  assert.deepEqual([at25.late, at25.dueToday], [420, 140]);
  assert.equal(horseMonthBalance(s, s.horses[0], "2026-12", d(25)).total, 560);
  // رجوع مسجّل اليوم 22 بتاريخ 25: الـ420 مستحقة ولا تتأجل، والـ140 قادمة.
  const planned = run(stop(wisam({ fee: 0 }), d(22)), "horse.services.save", { services: [{ serviceId: walkId(s), price: 620, startDate: d(25) }] }, d(22));
  const today = horseStatement(planned, planned.horses[0], d(22));
  assert.deepEqual([today.due, today.upcoming], [420, [{ date: d(25), amount: 140 }]]);
});
test("22: «آخر الشهر» موعد واحد فبند واحد، و«الشهر كاملًا» 620 كلها بموعد الفترة الأولى", () => {
  const end = walk(stop(wisam({ fee: 0, timing: "end" }), d(22)), d(25));
  assert.deepEqual(items(end, d(25)).filter((x) => x.kind === "service").map((x) => [x.amount, x.dueDate]), [[560, d(31)]]);
  const full = walk(stop(wisam({ fee: 0, policy: "full_month" }), d(22)), d(25));
  assert.deepEqual(items(full, d(25)).filter((x) => x.kind === "service").map((x) => [x.amount, x.dueDate]), [[620, d(1)]]);
});
test("22: دفعة قديمة على البند كله (560) لا تنفصل عنه ولو كان على الخيل بند أقدم غير مسدد", () => {
  const s = walk(stop(wisam({ fee: 3100, from: "2026-11-01" }), d(22)), d(25)), id = `service_${walkId(s)}_2026-12`;
  // سند محفوظ قبل القرار: كل البند مدفوع بتوزيع يدوي، وإيواء نوفمبر 3,100 غير مسدد.
  s.income.push({ id: "old_receipt", horseId: H, ownerId: "fahd", accountVersion: 1, status: "collected", amount: 560, collectedAt: d(25) + "T09:00:00.000Z", allocations: [{ id, kind: "service", dueDate: d(25), name: "تمشية 2026-12", amount: 560 }] } as Row);
  const a = horseAccount(s, s.horses[0], d(25));
  assert.deepEqual(a.items.filter((x) => x.id.includes("2026-12") && x.kind === "service").map((x) => [x.paid, x.remaining]), [[420, 0], [140, 0]]);
  assert.deepEqual([a.items.find((x) => x.id === "boarding_2026-11-01")!.remaining, a.credit], [3100, 0]);
});
test("22: دفعة يدوية على الفترة الثانية وحدها تبقى عليها، وإيقاف ثانٍ يحوّل الزائد إلى الفترة الأولى", () => {
  let s = walk(stop(wisam({ fee: 0 }), d(22)), d(25));
  const second = items(s, d(25)).find((x) => x.dueDate === d(25))!;
  s = pay(s, 140, d(25), { itemIds: [second.id] });
  assert.deepEqual(items(s, d(25)).filter((x) => x.kind === "service").map((x) => x.remaining), [420, 0]);
  s = stop(s, d(28));
  const a = horseAccount(s, s.horses[0], d(28));
  assert.deepEqual([a.items.filter((x) => x.kind === "service").map((x) => [x.amount, x.remaining]), a.credit], [[[420, 340], [60, 0]], 0], "3 أيام = 60، والـ80 الزائدة على الأولى");
});
test("21 و22 معًا: خدمة وقفت 10 ورجعت 15 ثم نقل 22: فهد 180 بموعد 1/12 و140 بموعد 15/12، وسعد 200 يوم النقل", () => {
  const s = move(walk(stop(wisam({ fee: 0 }), d(10)), d(15)), "saad", d(22));
  const service = (owner?: string) => items(s, d(22), owner).filter((x) => x.kind === "service").map((x) => [x.amount, x.dueDate]);
  assert.deepEqual(service("fahd"), [[180, d(1)], [140, d(15)]]);
  assert.deepEqual(service(), [[200, d(22)]]);
});
test("مطابقة ثلاثة أشهر (نوفمبر–يناير): مجموع الملاك = كشف الخيل = الإيراد، شهرًا شهرًا بالهللة", () => {
  const s = move(walk(stop(wisam({ from: "2026-11-10" }), d(5)), d(9)), "saad", d(22)), day = "2027-01-31", h = s.horses[0];
  for (const [month, boarding, services] of [["2026-11", 2170, 434], ["2026-12", 3100, 540], ["2027-01", 3100, 620]] as const) {
    const f = financialSummary(s, month, day);
    assert.deepEqual([f.expected, f.services], [boarding, services], month);
    const of = (owner: string) => horseAccount(s, h, day, day, owner).items.filter((x) => x.id.includes(month)).reduce((n, x) => n + cents(x.amount), 0);
    assert.equal(of("fahd") + of("saad"), cents(boarding + services), month);
    assert.equal(of(ALL_OWNERS), cents(boarding + services), month);
  }
});
test("خاصية 21 و22: أي أيام وسعر: المجموع لا يتغير، ومجموع الملاك = الكشف كله، ولا موعد للجديد قبل النقل، وصاحب الخيل والإدارة على الأرقام نفسها", async () => {
  await fc.assert(fc.property(fc.uniqueArray(fc.integer({ min: 2, max: 31 }), { minLength: 4, maxLength: 4 }), fc.integer({ min: 1, max: 99999 }), fc.boolean(), fc.constantFrom("start", "end"), fc.constantFrom("per_day", "full_month"),
    (days, price, back, timing, policy) => {
      const [a, b, c, e] = days.sort((x, y) => x - y);
      const before = walk(stop(wisam({ fee: 1000.01, price: price / 100, timing, policy }), d(a)), d(b), price / 100);
      const s = move(move(before, "saad", d(c)), back ? "fahd" : "nasser", d(e)), owners = ["fahd", "saad", "nasser"];
      const sum = (owner: string, st = s) => items(st, d(31), owner).reduce((n, x) => n + cents(x.amount), 0);
      assert.equal(sum(ALL_OWNERS), sum(ALL_OWNERS, before));
      assert.equal(owners.reduce((n, o) => n + sum(o), 0), sum(ALL_OWNERS));
      assert.ok(items(s, d(31), "saad").every((x) => x.dueDate >= d(c) && x.amount > 0));
      const now = String(s.horses[0].ownerId);
      assert.deepEqual(items(visibleState(s, ownerActor(now)), d(31)), items(s, d(31)));
      assert.equal(new Set(items(s, d(31)).map((x) => x.id)).size, items(s, d(31)).length);
    }), { numRuns: 80 });
});
