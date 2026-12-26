// إسطبلي (الجولة السابعة، العطل 79 وحكم محمد 4، D-132): سؤال «ينتقل» يعرض ما ينتقل فعلًا، وما دفعه القديم مقدّمًا يُستحق على الجديد من يوم النقل.
// برّاق باليد (ديسمبر 31 يومًا، بالأيام مقدّم): 3,100 ودخل 10/12 = 22 × 100 = 2,200 مدفوعة. حوافر 85.75 يوم 22/12 موعدها 1/1. نقل 23/12: للقديم 13 يومًا = 1,300 ومقدّمة 900،
// وعلى الجديد 9 أيام = 900 + 85.75 = 985.75.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as fc from "fast-check";
import { emptyState, visibleState, type Actor, type State } from "../functions/src/domain";
import { applyNow as applyCommand } from "./ownership";
import { accountRevision, ALL_OWNERS, horseAccount } from "../functions/src/accounts";
import { ownerTransferNeed } from "../functions/src/owner-transfer";
import { ownerChangeWarning } from "../src/billing-start";
import { horseStatement } from "../src/owner-statement";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const H = "barraq_horse", d = (n: number) => "2026-12-" + String(n).padStart(2, "0"), cents = (n: number) => Math.round(n * 100);
let seq = 0;
const run = (s: State, action: string, data: any, day: string, id: string | undefined = H) =>
  applyCommand(s, admin, { action, ...(id ? { id } : {}), requestId: "r7t_" + String(++seq).padStart(5, "0"), data }, day + "T09:00:00Z");
function horse({ fee = 3100, from = 10, policy = "per_day", timing = "start" } = {}): State {
  const s: State = { ...emptyState(), owners: [{ id: "nasser", displayName: "ناصر" }, { id: "hind", displayName: "هند" }, { id: "saad", displayName: "سعد" }] as any };
  return applyCommand(s, admin, { action: "horse.save", requestId: H, data: { name: "برّاق", ownerId: "nasser", status: "boarding", entryDate: d(from), dueDate: d(from), boardingFee: fee,
    billingPolicy: policy, paymentTiming: timing, feeding: [] } }, d(from) + "T06:00:00Z");
}
const pay = (s: State, amount: number, day: string) => run(s, "income.pay", { paymentType: "partial", periods: [], amount, paidAt: day, method: "bank", expectedRevision: accountRevision(s, s.horses[0]) }, day);
const move = (s: State, ownerId: string, day: string, ownerTransfer = "move") => {
  const h = s.horses[0];
  return run(s, "horse.save", { name: h.name, ownerId, status: h.status, entryDate: h.entryDate, dueDate: h.dueDate, boardingFee: h.boardingFee, billingPolicy: h.billingPolicy, paymentTiming: h.paymentTiming, feeding: [], ownerTransfer }, day);
};
const dues = (s: State, day: string, owner?: string) => horseAccount(s, s.horses[0], day, undefined, owner).items.map((x) => [x.kind, x.amount, x.dueDate]);
const says = (s: State, ownerId: string, day: string, ownerTransfer = "move") => ownerChangeWarning(s, { ...s.horses[0], ownerId, ownerTransfer }, day, "admin");
function barraq() {
  let s = pay(horse(), 2200, d(22));
  s = run(s, "service.save", { kind: "horse", name: "قص حوافر", billing: "per_use", unit: "time", price: 85.75 }, d(22), undefined);
  return run(s, "service.record", { serviceId: s.services[0].id, horseId: H, date: d(22), quantity: 1, expectedUnitPrice: 85.75 }, d(22), undefined);
}

test("79: «ينتقل» يعرض 985.75 (منها 900.00 كان القديم دافعها) لا 85.75، وهو ما يصير على الجديد بعد الحفظ", () => {
  const s = barraq(), text = says(s, "hind", d(23));
  assert.match(text, /985\.75 ر\.س/); assert.match(text, /منها 900\.00 ر\.س/);
  const after = move(s, "hind", d(23)), mine = horseAccount(after, after.horses[0], d(23));
  assert.equal(mine.outstanding, 985.75);
  assert.equal(horseAccount(after, after.horses[0], d(23), undefined, "nasser").credit, 900);
  // «يبقى» كما كان: مقدّمة ناصر 900.00 تغطي حوافره 85.75، فلا يبقى عليه شيء.
  assert.match(says(s, "hind", d(23), "keep"), /^يبقى ما دفعه ناصر عن الأيام القادمة دفعةً مقدّمة له/);
});
test("(العطل 96) «يبقى» يقول ما يُحتسب على الجديد من يوم النقل: أيامه وحدها، وهو ما يصير عليه بعد الحفظ", () => {
  // باليد: 9 أيام (23 إلى 31) × 100 = 900. وحوافر سُجّلت يوم النقل قبله 85.75 تبقى على ناصر (D-021، حكم 26 ديسمبر، 6؛ كانت على هند فصار 985.75).
  const s = run(barraq(), "service.record", { serviceId: barraq().services[0].id, horseId: H, date: d(23), quantity: 1, expectedUnitPrice: 85.75 }, d(23), undefined);
  assert.match(says(s, "hind", d(23), "keep"), /ويُحتسب على هند من يوم النقل 900\.00 ر\.س/);
  const after = move(s, "hind", d(23), "keep");
  assert.equal(horseAccount(after, after.horses[0], d(23)).outstanding, 900);
  // إسطبل يحسب «الشهر كاملًا»: ديسمبر كله على القديم، ولا شيء اليوم على الجديد، فلا سطر.
  assert.doesNotMatch(says(horse({ policy: "full_month" }), "hind", d(23), "keep"), /ويُحتسب على هند/);
});
test("79: بلا دفع مقدّم النص والمبلغ كما كانا", () => {
  assert.equal(says(horse(), "hind", d(23)), "ينتقل إلى هند: المتبقي على هذا الخيل 2,200.00 ر.س. ويبقى لدى ناصر ما دفعه فقط.");
});
test("حكم 4: ما دفعه القديم مقدّمًا موعده على الجديد يوم النقل: ليس متأخرًا يومه، ومتأخر من الغد", () => {
  const s = move(barraq(), "hind", d(23));
  assert.deepEqual(dues(s, d(23)), [["boarding", 900, d(23)], ["service", 85.75, "2027-01-01"]]);
  assert.deepEqual(dues(s, d(23), "nasser"), [["boarding", 1300, d(10)]]);
  const at = horseStatement(s, s.horses[0], d(23));
  assert.deepEqual([at.late, at.dueToday, horseStatement(s, s.horses[0], d(24)).late], [0, 900, 900]);
  // المالك الجديد يرى الموعد نفسه من وثيقة خيله، بلا اسم القديم.
  const mine = visibleState(s, { uid: "u", role: "owner", displayName: "هند", ownerRecordId: "hind" });
  assert.deepEqual(dues(mine, d(23)), dues(s, d(23)));
  assert.doesNotMatch(JSON.stringify(mine.horses), /nasser|ناصر/);
  assert.deepEqual(horseAccount(s, s.horses[0], d(23), undefined, ALL_OWNERS).items.map((x) => x.amount), [2200, 85.75]);
});
test("حكم 4: دفع جزء من الشهر: غير المسدد ينتقل بموعده، والمدفوع مقدّمًا موعده يوم النقل، والدفعة تغطي الاثنين", () => {
  // 3,100 من 1/12، دفع 3,000، ونُقل 22/12: للقديم 21 يومًا = 2,100 ومقدّمة 900. على الجديد 1,000: 100 لم تُسدَّد موعدها 1/12، و900 موعدها 22/12.
  let s = move(pay(horse({ from: 1 }), 3000, d(2)), "hind", d(22));
  assert.deepEqual(dues(s, d(22)), [["boarding", 900, d(22)], ["boarding", 100, d(1)]].reverse());
  assert.deepEqual([horseStatement(s, s.horses[0], d(22)).late, horseStatement(s, s.horses[0], d(22)).dueToday], [100, 900]);
  s = pay(s, 1000, d(22));
  const a = horseAccount(s, s.horses[0], d(22));
  assert.deepEqual([a.outstanding, a.credit], [0, 0]);
});
test("حكم 4: نقل ثانٍ «ينتقل» يحمل الموعد، و«يبقى» يبدأ من يومه، والشهر التالي بموعده المعتاد", () => {
  const first = move(barraq(), "hind", d(23));
  assert.deepEqual(dues(move(first, "saad", d(26)), d(26))[0], ["boarding", 900, d(23)]);
  const kept = move(first, "saad", d(26), "keep");
  assert.deepEqual([dues(kept, d(26)), dues(kept, d(26), "hind")[0]], [[["boarding", 600, d(26)]], ["boarding", 300, d(23)]]);
  assert.deepEqual(horseAccount(first, first.horses[0], d(23), "2027-01-31").items.filter((x) => x.kind === "boarding").map((x) => [x.amount, x.dueDate]), [[900, d(23)], [3100, "2027-01-01"]]);
  // آخر الشهر: الموعد 31/12 بعد يوم النقل فيبقى.
  assert.deepEqual(dues(move(pay(horse({ timing: "end" }), 2200, d(12)), "hind", d(23)), d(23)), [["boarding", 900, d(31)]]);
});
type Step = { to: string; choice: string; gap: number; pay: number; fix: string; edit: boolean; fee: number };
const step: fc.Arbitrary<Step> = fc.record({ to: fc.constantFrom("nasser", "hind", "saad"), choice: fc.constantFrom("move", "keep"), gap: fc.integer({ min: 0, max: 9 }),
  pay: fc.oneof(fc.constant(0), fc.integer({ min: 1, max: 700000 })), fix: fc.constantFrom("", "", "start", "fee"), edit: fc.boolean(), fee: fc.integer({ min: 1, max: 500000 }) });
/** محاولة قد يرفضها الخادم (رسوم شهر مسدد، أو بداية بعد دفعة): الحالة كما كانت. */
const attempt = (s: State, change: (x: State) => State) => { try { return change(s); } catch { return s; } };
const edited = (s: State, day: string, data: any) => { const h = s.horses[0]; return run(s, "horse.save", { name: h.name, ownerId: h.ownerId, status: h.status, entryDate: h.entryDate, dueDate: h.dueDate, boardingFee: h.boardingFee,
  billingPolicy: h.billingPolicy, paymentTiming: h.paymentTiming, feeding: [], ...data }, day); };
const OWNERS = ["nasser", "hind", "saad"], NAMES: Record<string, string> = { nasser: "ناصر", hind: "هند", saad: "سعد" };
/** ما على المالك من الخيل بالهللة لكل موعد. */
const byDue = (s: State, day: string, owner?: string, field: "amount" | "remaining" = "amount") => { const out = new Map<string, number>();
  for (const x of horseAccount(s, s.horses[0], day, undefined, owner).items) out.set(x.dueDate, (out.get(x.dueDate) || 0) + cents(x[field])); return out; };
function chain(fee: number, from: number, policy: string, timing: string, walk: number, steps: Step[]) {
  let s = horse({ fee: fee / 100, from, policy, timing }), n = from;
  if (walk) s = attempt(run(s, "service.save", { kind: "horse", name: "تمشية", billing: "monthly", price: walk / 100 }, d(n), undefined), (x) => run(x, "horse.services.save", { services: [{ serviceId: x.services[0].id, price: walk / 100, startDate: d(n) }] }, d(n)));
  let moves = 0;
  for (const x of steps) {
    const h = s.horses[0];
    if (x.pay) s = attempt(s, (y) => pay(y, x.pay / 100, d(n)));
    if (x.fix === "start") { const start = d(Number(h.entryDate.slice(8)) + 1); if (start <= d(n)) s = attempt(s, (y) => edited(y, d(n), { entryDate: start, dueDate: start })); }
    if (x.fix === "fee") s = attempt(s, (y) => edited(y, d(n), { boardingFee: x.fee / 100, feeFromMonth: "2026-12" }));
    n = Math.min(31, n + x.gap);
    const day = d(n), old = String(s.horses[0].ownerId);
    if (x.to === old) continue;
    const before = s, asked = { ownerId: x.to, ownerTransfer: x.choice, ...(x.edit ? { boardingFee: x.fee / 100, feeFromMonth: "2026-12" } : {}) }, plain = { ownerId: x.to, ownerTransfer: x.choice };
    s = attempt(s, (y) => edited(y, day, asked));
    const form = s === before ? plain : asked;
    if (s === before) s = edited(s, day, plain);
    moves++;
    // 1) مجموع الملاك = كشف الخيل بالهللة، وما يراه المالك الجديد = ما تراه الإدارة.
    assert.equal(OWNERS.reduce((m, o) => m + cents(horseAccount(s, s.horses[0], day, undefined, o).charged), 0), cents(horseAccount(s, s.horses[0], day, undefined, ALL_OWNERS).charged), "المجموع");
    const mine = visibleState(s, { uid: "u", role: "owner", displayName: "م", ownerRecordId: x.to });
    assert.deepEqual(dues(mine, day), dues(s, day), "وثيقة الخيل");
    // 2) المعروض في السؤال = ما زاد على الجديد فعلًا بعد الحفظ.
    const gained = cents(horseAccount(s, s.horses[0], day).charged) - cents(horseAccount(before, before.horses[0], day, undefined, x.to).charged);
    if (x.choice === "move" && gained > 0) {
      const text = ownerChangeWarning(before, { ...before.horses[0], ...form }, day, "admin").replace(/[\u2066-\u2069,]/g, "");
      const shown = Number(/(\d+\.\d\d) ر\.س/.exec(text)?.[1]);
      assert.ok(text === "" ? !ownerTransferNeed(before, before.horses[0], day).needed : cents(shown) === gained, `${text} ≠ ${gained / 100}`);
      const left = /والمتبقي عليه (\d+\.\d\d) ر\.س/.exec(text)?.[1], owes = (y: State, o?: string) => cents(horseAccount(y, y.horses[0], day, undefined, o).outstanding);
      if (left) assert.equal(cents(Number(left)), owes(s) - owes(before, x.to), NAMES[x.to]);
    }
    // 3) لا موعد قبل يوم النقل لمبلغ كان القديم سدّده: ما وصل الجديد بموعد سابق لا يزيد على ما بقي على القديم بالموعد نفسه. و«يبقى»: لا موعد قبل يومه.
    if (form === plain || !x.edit) {
      const had = byDue(before, day, x.to), owed = byDue(before, day, old, "remaining");
      for (const [due, amount] of byDue(s, day)) if (due < day) assert.ok(amount - (had.get(due) || 0) <= (x.choice === "keep" ? 0 : owed.get(due) || 0), `${x.choice} ${due}: ${amount}`);
    }
  }
  return moves;
}
test("خاصية D-132: سلاسل نقلين وثلاثة («يبقى» و«ينتقل»، ورجوع لأول مالك) مع سداد ومقدّم وتغيير الرسوم أو بداية الاحتساب بينها ومعها", async () => {
  let moves = 0;
  await fc.assert(fc.property(fc.integer({ min: 1, max: 500000 }), fc.integer({ min: 1, max: 20 }), fc.constantFrom("per_day", "full_month"), fc.constantFrom("start", "end"),
    fc.constantFrom(0, 62000), fc.array(step, { minLength: 2, maxLength: 4 }), (fee, from, policy, timing, walk, steps) => { moves += chain(fee, from, policy, timing, walk, steps); }),
    { numRuns: Number(process.env.R7_RUNS || 200) });
  assert.ok(moves > 100, "النقل انحفظ فعلًا");
  if (process.env.R7_RUNS) console.log("نقل محفوظ ومفحوص: " + moves);
});
