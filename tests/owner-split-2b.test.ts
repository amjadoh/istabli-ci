// إسطبلي (T-153، D-021 حكم 26 ديسمبر، 5 إلى 8، من D-118 وD-120): مبلغ قديم على مالك رجع إليه الخيل، وبند يوم البيع. كل سطر من الحكم بأرقامه.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fresh } from "./ownership";
import { applyCommand, emptyState, visibleState, type Actor, type State } from "../functions/src/domain";
import { accountRevision, horseAccount, monthOwnership } from "../functions/src/accounts";
import { bookingPolicy } from "../functions/src/services";
import { recordDueServices } from "../functions/src/service-schedule";
import { ownerChangeWarning, ownerTransferInfo } from "../src/billing-start";

const H = "najma_horse", admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const eye = (id: string, role: "owner" | "viewer" = "owner"): Actor => ({ uid: "u_" + id + role, role, displayName: id, ownerRecordId: id });
const people = ["fahd:فهد", "saad:سعد", "nasser:ناصر"].map((x) => ({ id: x.split(":")[0], displayName: x.split(":")[1] }));
let n = 0;
const run = (s: State, action: string, data: Record<string, any>, now: string, id?: string, who = admin) =>
  applyCommand(s, who, { action, id, requestId: `split2b_req_${++n}`, data: fresh(s, data) }, now.length === 10 ? now + "T09:00:00Z" : now);
const form = (ownerId: string) => ({ name: "نجمة", ownerId, status: "boarding", entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: 0, billingPolicy: "full_month", paymentTiming: "end", feeding: [] });
const base = (): State => applyCommand({ ...emptyState(), owners: people as any } as State, admin, { action: "horse.save", requestId: H, data: form("fahd") }, "2026-12-01T06:00:00Z");
const move = (s: State, ownerId: string, now: string, ownerTransfer: "move" | "keep" | undefined = "move") => run(s, "horse.save", { ...form(ownerId), dueDate: s.horses[0].dueDate, ownerTransfer }, now, H);
const due = (s: State, now: string) => { const x = structuredClone(s); recordDueServices(x, now.length === 10 ? now + "T09:00:00Z" : now); return x; };
const pay = (was: State, amount: number, now: string, s = due(was, now)) => run(s, "income.pay", { paymentType: "partial", periods: [], amount, paidAt: now.slice(0, 10), method: "cash", expectedRevision: accountRevision(s, s.horses[0]) }, now, H);
const voidPay = (was: State, now: string, s = due(was, now)) => run(s, "income.void", { reason: "شيك مرتجع", expectedRevision: accountRevision(s, s.horses[0]) }, now, s.income.at(-1)!.id);
const accountOf = (s: State, who: string, day: string) => horseAccount(s, s.horses[0], day, undefined, who);
/** ما على كل مالك (محمّل، متبقٍّ، دفعة مقدّمة). والمالك الحالي يراه نفسه من وثيقة خيله وحدها. */
const owed = (s: State, day: string) => {
  const current = String(s.horses[0].ownerId), his = visibleState(s, eye(current));
  assert.deepEqual(horseAccount(his, his.horses[0], day).items.map((x) => [x.id, x.amount]), accountOf(s, current, day).items.map((x) => [x.id, x.amount]), "جهاز المالك الحالي كالإدارة");
  return Object.fromEntries(people.map((o) => [o.id, accountOf(s, o.id, day)]).map(([id, a]: any) => [id, [a.charged, a.outstanding, a.credit]]));
};
const none = [0, 0, 0];
const treat = (s: State, name: string, day: string, now = day, extra: object = {}) => run(s, "expense.save",
  { name, cost: 100, frequency: "once", expenseKind: "operating", expenseCategory: "other", chargedTo: "owner", allocationScope: "selected", horseIds: [H], incurredAt: day, ...extra }, now);
const RIDE = { kind: "booking", name: "ركوب", description: "", visitorPrice: 150, ownerPrice: 200, ownerFree: false, duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6],
  from: "16:00", to: "19:00", capacity: 3, policy: { freeHours: 12, noShow: "full", percent: 0 } };
function booked(date: string) {
  const s = run(base(), "service.save", RIDE, "2026-12-02", "ride_service"), policy = bookingPolicy(s.services[0], 200, "owner").text;
  const next = run(s, "booking.create", { who: "owner", horseId: H, serviceId: s.services[0].id, date, time: "17:00", acceptPolicy: true, expectedPrice: 200, expectedPolicy: policy }, "2026-12-03");
  return { s: next, id: String(next.bookings[0].id) };
}
const mark = (s: State, id: string, attended: boolean, now: string) => run(s, "booking.attendance", { attended }, now, id);
const ridden = (attended: boolean) => { const { s, id } = booked("2026-12-05"); return { s: mark(s, id, attended, "2026-12-05T17:00:00Z"), id }; };
const waive = (s: State, id: string, now: string, undo = false, reason = "اتفاق مع فهد") => run(s, "booking.fee.waive", { reason, ...(undo ? { undo: true } : {}) }, now, id);


const D = "2026-12-15", MORNING = D + "T06:00:00Z", SALE = D + "T10:00:00Z", LATER = D + "T12:00:00Z";
/** بند 100.00 سُجّل يوم البيع في الوقت المطلوب. */
const KINDS: Record<string, (s: State, now: string) => State> = {
  expense: (s, now) => treat(s, "علاج", D, now),
  service: (s, now) => run(s, "service.record", { serviceId: "hoof_service", horseId: H, date: D, quantity: 1, expectedUnitPrice: 100 }, now),
};
const stable = () => run(base(), "service.save", { kind: "horse", name: "قص حوافر", billing: "per_use", unit: "time", price: 100 }, "2026-12-02", "hoof_service");
/** ما يقوله النموذج قبل البيع = ما يحدث بعده بالهللة، والمجموع = كشف الخيل. */
function sold(s: State, to: string, now: string, choice: "move" | "keep") {
  const day = now.slice(0, 10), old = String(s.horses[0].ownerId), values = { ...s.horses[0], ...form(to), dueDate: s.horses[0].dueDate, ownerTransfer: choice }, text = ownerChangeWarning(s, values, day, "admin").replace(/[⁦-⁩,]/g, "");
  const before = accountOf(s, to, day).charged, after = move(s, to, now, choice), gained = accountOf(after, to, day).charged - before, left = accountOf(after, old, day).outstanding;
  const shown = Number(/(\d+\.\d\d) ر\.س/.exec(text)?.[1] || 0);
  if (ownerTransferInfo(s, values, day, "admin")) assert.equal(Math.round(shown * 100), Math.round((choice === "move" ? gained : left || gained) * 100), text);
  else assert.equal(gained, 0, "بلا سؤال: لا شيء ينتقل");
  assert.equal(Math.round(people.reduce((sum, o) => sum + accountOf(after, o.id, day).charged, 0) * 100), Math.round(accountOf(after, "*", day).charged * 100), "مجموع الملاك = كشف الخيل");
  return after;
}
const both = ["move", "keep"] as const;
test("(ب) بند 100.00 سُجّل الساعة 9 والبيع الساعة 1: المسدد والباقي قبل البيع", () => {
  for (const [kind, add] of Object.entries(KINDS)) for (const [paid, move_, keep] of [
    [60, { fahd: [60, 0, 0], saad: [40, 40, 0], nasser: none }, { fahd: [100, 40, 0], saad: none, nasser: none }],
    [0, { fahd: none, saad: [100, 100, 0], nasser: none }, { fahd: [100, 100, 0], saad: none, nasser: none }],
    [100, { fahd: [100, 0, 0], saad: none, nasser: none }, { fahd: [100, 0, 0], saad: none, nasser: none }],
  ] as const) for (const choice of both) {
    const s = add(stable(), MORNING), ready = paid ? pay(s, paid, D + "T07:00:00Z") : s;
    assert.deepEqual(owed(sold(ready, "saad", SALE, choice), D), choice === "move" ? move_ : keep, `${kind} ${paid} ${choice}`);
  }
});
test("(ب) سُجّل بعد البيع في اليوم نفسه: 100.00 على سعد في الخيارين", () => {
  for (const [kind, add] of Object.entries(KINDS)) for (const choice of both)
    assert.deepEqual(owed(add(move(stable(), "saad", SALE, choice), LATER), D), { fahd: none, saad: [100, 100, 0], nasser: none }, kind + choice);
});
test("(ب) موعد مجدول يوم البيع: أُكّد قبله فهو على فهد في «يبقى»، وأُكّد بعده فهو على سعد", () => {
  let s = run(base(), "service.save", { kind: "horse", name: "تمشية", billing: "per_use", unit: "time", price: 100, schedule: { mode: "confirm", days: [0, 1, 2, 3, 4, 5, 6], time: "07:00" } }, "2026-12-14T19:00:00Z", "walk_service");
  s = run(s, "horse.services.save", { services: [{ serviceId: "walk_service", price: 100 }] }, "2026-12-14T19:30:00Z", H);
  recordDueServices(s, D + "T05:00:00Z");
  const slot = s.horses[0].serviceCharges.find((c: any) => (c.scheduledFor || c.date) === D)!, done = (x: State, now: string) => run(x, "service.performance", { chargeId: slot.id, version: slot.version, decision: "done" }, now, H);
  assert.ok(slot.pending);
  assert.deepEqual(owed(sold(done(s, MORNING), "saad", SALE, "keep"), D), { fahd: [100, 100, 0], saad: none, nasser: none });
  assert.deepEqual(owed(sold(pay(done(s, MORNING), 60, D + "T07:00:00Z"), "saad", SALE, "move"), D), { fahd: [60, 0, 0], saad: [40, 40, 0], nasser: none });
  for (const choice of both) assert.deepEqual(owed(done(move(s, "saad", SALE, choice), LATER), D), { fahd: none, saad: [100, 100, 0], nasser: none }, choice);
});
test("(ب) الإيواء والخدمة الشهرية كما هما: يوم النقل لسعد", () => {
  const daily = (ownerId: string) => ({ ...form(ownerId), boardingFee: 3100, billingPolicy: "per_day" }), s = applyCommand({ ...emptyState(), owners: people as any } as State, admin, { action: "horse.save", requestId: H, data: daily("fahd") }, "2026-12-01T06:00:00Z");
  for (const choice of both) {
    const after = run(s, "horse.save", { ...daily("saad"), ownerTransfer: choice }, SALE, H);
    // باليد: 3,100 ÷ 31 = 100 لليوم. فهد 1 إلى 14 = 1,400، وسعد 15 إلى 31 = 1,700. و«ينتقل» بلا سداد: كله على سعد.
    assert.deepEqual([owed(after, D).fahd[0], owed(after, D).saad[0]], choice === "keep" ? [1400, 1700] : [0, 3100]);
  }
});
test("(ب) مصروف واحد على خيلين، بيع أحدهما يومه: حصته وحدها 50.00، والثاني كما هو", () => {
  const two = applyCommand(base(), admin, { action: "horse.save", requestId: "rih_horse", data: { ...form("fahd"), name: "ريح" } }, "2026-12-01T06:30:00Z");
  const s = pay(run(two, "expense.save", { name: "علاج", cost: 100, frequency: "once", expenseKind: "operating", expenseCategory: "other", chargedTo: "owner", allocationScope: "selected", horseIds: [H, "rih_horse"], incurredAt: D }, MORNING), 30, D + "T07:00:00Z");
  for (const choice of both) {
    const after = sold(s, "saad", SALE, choice);
    assert.deepEqual(owed(after, D), choice === "move" ? { fahd: [30, 0, 0], saad: [20, 20, 0], nasser: none } : { fahd: [50, 20, 0], saad: none, nasser: none });
    assert.equal(horseAccount(after, after.horses[1], D).outstanding, 50);
  }
});
test("(ب) نقلان في اليوم نفسه: كل بند على من كان الخيل باسمه وقت تسجيله", () => {
  const first = move(KINDS.expense(stable(), MORNING), "saad", SALE, "keep"), s = KINDS.service(first, D + "T11:00:00Z");
  assert.deepEqual(owed(sold(s, "nasser", LATER, "keep"), D), { fahd: [100, 100, 0], saad: [100, 100, 0], nasser: none });
  assert.deepEqual(owed(sold(pay(s, 60, D + "T11:30:00Z"), "nasser", LATER, "move"), D), { fahd: [100, 100, 0], saad: [60, 0, 0], nasser: [40, 40, 0] });
});
test("(ب) بعد البيع: إلغاء الدفعة يُبقي حصة فهد عليه، وتعديل المصروف وإلغاؤه يتبعان الحصص", () => {
  const paid = pay(KINDS.expense(stable(), MORNING), 60, D + "T07:00:00Z");
  assert.deepEqual(owed(voidPay(move(paid, "saad", SALE), "2026-12-16"), "2026-12-16"), { fahd: [60, 60, 0], saad: [40, 40, 0], nasser: none });
  const open = move(KINDS.expense(stable(), MORNING), "saad", SALE, "keep"), id = open.expenses[0].id;
  const edit = (s: State, cost: number) => run(s, "expense.save", { name: "علاج", cost, frequency: "once", expenseKind: "operating", expenseCategory: "other", chargedTo: "owner", allocationScope: "selected", horseIds: [H], incurredAt: D }, "2026-12-16", id);
  assert.deepEqual(owed(edit(open, 70), "2026-12-16"), { fahd: [70, 70, 0], saad: none, nasser: none });
  assert.deepEqual(owed(run(open, "expense.delete", {}, "2026-12-16", id), "2026-12-16"), { fahd: none, saad: none, nasser: none });
  const cancelled = move(KINDS.service(stable(), MORNING), "saad", SALE, "keep");
  assert.deepEqual(owed(run(cancelled, "service.record.cancel", { chargeId: cancelled.horses[0].serviceCharges[0].id, reason: "خطأ" }, "2026-12-16", H), "2026-12-16"), { fahd: none, saad: none, nasser: none });
});

/** 100.00 على فهد، وبيع لسعد «يبقى» يوم 7. */
const kept = (add: (s: State) => State = (s) => treat(s, "علاج", "2026-12-05")) => move(add(stable()), "saad", "2026-12-07", "keep");
const back = (s = kept()) => move(s, "fahd", "2026-12-09");
test("(أ) 100.00 قديمة على فهد ورجع إليه الخيل ثم باعه لناصر: «ينتقل» 100 على ناصر، وبعد سداد 30 فـ70؛ و«يبقى» كله على فهد", () => {
  const services = (s: State) => run(s, "service.record", { serviceId: "hoof_service", horseId: H, date: "2026-12-05", quantity: 1, expectedUnitPrice: 100 }, "2026-12-05");
  for (const add of [undefined, services]) {
    const s = back(kept(add)), some = pay(s, 30, "2026-12-09"), full = pay(s, 100, "2026-12-09");
    assert.deepEqual(owed(sold(s, "nasser", "2026-12-10", "move"), "2026-12-10"), { fahd: none, saad: none, nasser: [100, 100, 0] });
    assert.deepEqual(owed(sold(some, "nasser", "2026-12-10", "move"), "2026-12-10"), { fahd: [30, 0, 0], saad: none, nasser: [70, 70, 0] });
    assert.deepEqual(owed(sold(full, "nasser", "2026-12-10", "move"), "2026-12-10"), { fahd: [100, 0, 0], saad: none, nasser: none });
    assert.deepEqual(owed(sold(s, "nasser", "2026-12-10", "keep"), "2026-12-10"), { fahd: [100, 100, 0], saad: none, nasser: none });
    assert.deepEqual(owed(sold(some, "nasser", "2026-12-10", "keep"), "2026-12-10"), { fahd: [100, 70, 0], saad: none, nasser: none });
  }
});
test("(أ) لم يرجع الخيل لفهد وباعه سعد لناصر: 100.00 تبقى على فهد في الخيارين", () => {
  for (const choice of both) assert.deepEqual(owed(move(kept(), "nasser", "2026-12-10", choice), "2026-12-10"), { fahd: [100, 100, 0], saad: none, nasser: none }, choice);
});
test("(أ) النموذج يقول ما ينتقل: 100.00، لا «ما دفعه فهد»", () => {
  const s = back(), text = ownerChangeWarning(s, { ...s.horses[0], ...form("nasser"), ownerTransfer: "move" }, "2026-12-10", "admin").replace(/[⁦-⁩]/g, "");
  assert.equal(text, "ينتقل إلى ناصر: المتبقي على هذا الخيل 100.00 ر.س. ويبقى لدى فهد ما دفعه فقط.");
});
test("(أ) جلسة حضرها فهد وبقيت عليه: تنتقل إلى ناصر، وإلغاؤها ثم «لم يحضر» عليه", () => {
  const { s, id } = ridden(true), after = move(move(move(s, "saad", "2026-12-07", "keep"), "fahd", "2026-12-09"), "nasser", "2026-12-10");
  assert.deepEqual(owed(after, "2026-12-10"), { fahd: none, saad: none, nasser: [200, 200, 0] });
  assert.deepEqual(owed(mark(waive(after, id, "2026-12-11", true), id, false, "2026-12-12"), "2026-12-12"), { fahd: none, saad: none, nasser: [200, 200, 0] });
});
test("(أ) بعد البيع: إلغاء دفعة فهد يُبقي 30 عليه، وتعديل المصروف وحذفه لا يعيدان 100 إليه", () => {
  const sale = move(pay(back(), 30, "2026-12-09"), "nasser", "2026-12-10");
  assert.deepEqual(owed(voidPay(sale, "2026-12-11"), "2026-12-11"), { fahd: [30, 30, 0], saad: none, nasser: [70, 70, 0] });
  // ومنه مصروف منسي حُمّل على فهد باختيار (D-121) ثم رجع الخيل إليه وباعه.
  const chosen = treat(move(stable(), "saad", "2026-12-07"), "علاج", "2026-12-05", "2026-12-08", { billedOwner: "previous" });
  for (const [s, billedOwner] of [[kept(), undefined], [chosen, "previous"], [chosen, ""], [chosen, undefined]] as const) {
    const after = move(back(s), "nasser", "2026-12-10"), id = after.expenses[0].id;
    assert.deepEqual(owed(after, "2026-12-10"), { fahd: none, saad: none, nasser: [100, 100, 0] });
    const edit = (cost: number) => run(after, "expense.save", { name: "علاج", cost, frequency: "once", expenseKind: "operating", expenseCategory: "other", chargedTo: "owner", allocationScope: "selected", horseIds: [H], incurredAt: "2026-12-05", ...(billedOwner === undefined ? {} : { billedOwner }) }, "2026-12-11", id);
    for (const cost of [100, 70]) assert.deepEqual(owed(edit(cost), "2026-12-11"), { fahd: none, saad: none, nasser: [cost, cost, 0] });
    assert.deepEqual(owed(run(after, "expense.delete", {}, "2026-12-11", id), "2026-12-11"), { fahd: none, saad: none, nasser: none });
  }
});
test("(أ) رجع إلى فهد مرتين، ورجع أخيرًا بعد البيع: 100.00 مرة واحدة على من هي عليه", () => {
  const twice = back(move(back(), "saad", "2026-12-10", "keep")), day = "2026-12-14";
  assert.deepEqual(owed(twice, day), { fahd: [100, 100, 0], saad: none, nasser: none });
  const nasser = move(twice, "nasser", "2026-12-12");
  assert.deepEqual(owed(nasser, day), { fahd: none, saad: none, nasser: [100, 100, 0] });
  assert.deepEqual(owed(move(nasser, "fahd", "2026-12-13", "keep"), day), { fahd: none, saad: none, nasser: [100, 100, 0] });
  assert.deepEqual(owed(move(nasser, "fahd", "2026-12-13", "move"), day), { fahd: [100, 100, 0], saad: none, nasser: none });
});
test("(أ) شهر أُقفل قبل البيع ثم فُتح: 100.00 فيه على فهد، والبيع في الشهر بعده على ناصر؛ والتقرير كما هو", () => {
  let s = run(stable(), "finance.rollover", {}, "2026-12-02");
  s = move(treat(s, "علاج", "2026-12-05"), "saad", "2026-12-07", "keep");
  s = run(s, "finance.rollover", {}, "2027-01-05");
  const saved = JSON.stringify(s.financialPeriods.find((p) => p.id === "2026-12")?.summary);
  s = move(move(s, "fahd", "2027-01-09"), "nasser", "2027-01-10");
  assert.deepEqual(owed(s, "2027-01-10"), { fahd: none, saad: none, nasser: [100, 100, 0] });
  assert.equal(JSON.stringify(s.financialPeriods.find((p) => p.id === "2026-12")?.summary), saved);
  const open = run(s, "finance.reopen", { month: "2026-12", reason: "تصحيح" }, "2027-01-11"), then = monthOwnership(open, "2026-12");
  assert.deepEqual(people.map((o) => horseAccount(then, then.horses[0], "2026-12-31", undefined, o.id).outstanding), [100, 0, 0]);
  const closed = run(open, "finance.reclose", { month: "2026-12" }, "2027-01-11");
  assert.equal(JSON.stringify(closed.financialPeriods.find((p) => p.id === "2026-12")?.summary), saved);
  assert.deepEqual(owed(closed, "2027-01-11"), { fahd: none, saad: none, nasser: [100, 100, 0] });
});

/** بند 100.00 من أيام فهد (5 ديسمبر) يُصحَّح بعد البيع: مصروف، أو موعد مؤكد بعدد مراته (10.00 للمرة) فيُصحَّح ولو سُدّد منه؛ والمصروف الذي عليه دفعة لا يُعدَّل، كما كان. */
const scheduled = () => {
  let s = run(stable(), "service.save", { kind: "horse", name: "تمشية", billing: "per_use", unit: "time", price: 10, schedule: { mode: "confirm", days: [6], time: "07:00" } }, "2026-12-04", "walk_service");
  s = run(s, "horse.services.save", { services: [{ serviceId: "walk_service", price: 10 }] }, "2026-12-04T10:00:00Z", H);
  recordDueServices(s, "2026-12-05T05:00:00Z");
  return perform(s, 10, "2026-12-05T06:00:00Z");
};
const slotOf = (s: State) => s.horses[0].serviceCharges.find((c: any) => c.source === "scheduled")!;
const perform = (s: State, quantity: number, now: string) => run(s, "service.performance", { chargeId: slotOf(s).id, version: slotOf(s).version, decision: "done", quantity, reason: "تصحيح" }, now, H);
const fix = (s: State, cost: number, day = "2026-12-16") => s.expenses.length
  ? run(s, "expense.save", { name: "علاج", cost, frequency: "once", expenseKind: "operating", expenseCategory: "other", chargedTo: "owner", allocationScope: "selected", horseIds: [H], incurredAt: "2026-12-05" }, day, s.expenses[0].id)
  : perform(s, cost / 10, day);
const corrected = (s: State, cost: number) => { const x = fix(s, cost); assert.equal(Math.round(people.reduce((sum, o) => sum + accountOf(x, o.id, "2026-12-16").charged, 0) * 100), cost * 100, "المجموع = المبلغ المصحح"); return owed(x, "2026-12-16"); };
const expensed = () => treat(stable(), "علاج", "2026-12-05"), sale = (s: State, choice?: "move" | "keep") => run(s, "horse.save", { ...form("saad"), dueDate: s.horses[0].dueDate, ...(choice ? { ownerTransfer: choice } : {}) }, D, H);
test("(ج) «يبقى» وما دفع: إلى 130 = فهد 130، وإلى 80 = فهد 80، وسعد 0", () => {
  for (const make of [expensed, scheduled]) for (const cost of [130, 80])
    assert.deepEqual(corrected(sale(make(), "keep"), cost), { fahd: [cost, cost, 0], saad: none, nasser: none }, make.name + cost);
});
test("(ج) «يبقى» ودفع 60: إلى 130 باقي فهد 70، وإلى 50 = فهد 50 مسددة ومقدّمة 10", () => {
  const s = sale(pay(scheduled(), 60, "2026-12-10"), "keep");
  assert.deepEqual(corrected(s, 130), { fahd: [130, 70, 0], saad: none, nasser: none });
  assert.deepEqual(corrected(s, 50), { fahd: [50, 0, 10], saad: none, nasser: none });
});
test("(ج) «ينتقل» ودفع 60: إلى 130 سعد 70، وإلى 80 سعد 20، وإلى 50 فهد 50 مسددة ومقدّمة 10 وسعد 0", () => {
  const s = sale(pay(scheduled(), 60, "2026-12-10"), "move");
  assert.deepEqual(corrected(s, 130), { fahd: [60, 0, 0], saad: [70, 70, 0], nasser: none });
  assert.deepEqual(corrected(s, 80), { fahd: [60, 0, 0], saad: [20, 20, 0], nasser: none });
  assert.deepEqual(corrected(s, 50), { fahd: [50, 0, 10], saad: none, nasser: none });
  // نزل ثم رجع: الحصص كما كانت.
  assert.deepEqual(corrected(fix(s, 50), 100), { fahd: [60, 0, 0], saad: [40, 40, 0], nasser: none });
  // المصروف نفسه عليه دفعة، فتعديله مرفوض كما كان؛ وبعد إلغاء الدفعة يبقى مقفلًا.
  assert.throws(() => fix(sale(pay(expensed(), 60, "2026-12-10"), "move"), 130), /استُلم جزء منه/);
});
test("(ج) بيع بلا سؤال وفهد مسدد الـ100: إلى 130 الـ30 على فهد؛ ولو سُئل بسبب بند ثانٍ واختير «ينتقل» فهي على سعد", () => {
  const paid = pay(scheduled(), 100, "2026-12-10");
  assert.equal(ownerTransferInfo(paid, { ...paid.horses[0], ...form("saad") }, D, "admin"), null);
  assert.deepEqual(corrected(sale(paid), 130), { fahd: [130, 30, 0], saad: none, nasser: none });
  const more = run(paid, "service.record", { serviceId: "hoof_service", horseId: H, date: "2026-12-11", quantity: 1, expectedUnitPrice: 100 }, "2026-12-11"), after = owed(fix(sale(more, "move"), 130), "2026-12-16");
  assert.deepEqual(after, { fahd: [100, 0, 0], saad: [130, 130, 0], nasser: none });
});
test("(ج) سعد دفع حصته 40 ثم نزل المبلغ إلى 80: الزايد 20 مقدّمة لسعد لا لفهد، وإلى 50 فـ40 له و10 لفهد", () => {
  const s = pay(sale(pay(scheduled(), 60, "2026-12-10"), "move"), 40, "2026-12-15T11:00:00Z");
  assert.deepEqual(corrected(s, 80), { fahd: [60, 0, 0], saad: [20, 0, 20], nasser: none });
  assert.deepEqual(corrected(s, 50), { fahd: [50, 0, 10], saad: [0, 0, 40], nasser: none });
});
test("(ج) بعد بيع ثانٍ: الفرق على آخر من اختير، ومبلغ رجع لصاحبه ثم انتقل يصل المشتري وحده", () => {
  const first = sale(pay(scheduled(), 60, "2026-12-10"), "move");
  assert.deepEqual(corrected(move(first, "nasser", D + "T11:00:00Z", "keep"), 130), { fahd: [60, 0, 0], saad: [70, 70, 0], nasser: none });
  assert.deepEqual(corrected(move(first, "nasser", D + "T11:00:00Z", "move"), 130), { fahd: [60, 0, 0], saad: none, nasser: [70, 70, 0] });
  // سعد «يبقى» وله 40، رجع الخيل لفهد وأُلغيت دفعته 60، وباعه لناصر: 60 على ناصر، و40 وما يزيد على سعد.
  const back60 = move(voidPay(move(first, "fahd", D + "T11:00:00Z", "keep"), D + "T12:00:00Z"), "nasser", D + "T13:00:00Z", "move");
  assert.deepEqual(owed(back60, D), { fahd: none, saad: [40, 40, 0], nasser: [60, 60, 0] });
  assert.deepEqual(corrected(back60, 130), { fahd: none, saad: [70, 70, 0], nasser: [60, 60, 0] });
});
test("(د) علاج بتاريخ 18 سُجّل ودُفع يوم 14 والبيع يوم 15: سعد 100، ومقدّمة فهد 100", () => {
  const s = pay(treat(stable(), "علاج", "2026-12-18", "2026-12-14"), 100, "2026-12-14T10:00:00Z");
  for (const choice of both) assert.deepEqual(owed(sold(s, "saad", SALE, choice), D), { fahd: [0, 0, 100], saad: [100, 100, 0], nasser: none }, choice);
});
test("(هـ) شهر معاد فتحه: حضور حجز بقي على فهد يبقى في ديسمبر عليه بعد رجوع الخيل وبيعه في يناير، لا على سعد", () => {
  const { s: first, id } = booked("2026-12-08");
  let s = run(first, "finance.rollover", {}, "2026-12-03T10:00:00Z");
  s = run(move(s, "saad", "2026-12-07", "keep"), "finance.rollover", {}, "2027-01-05");
  s = run(s, "finance.reopen", { month: "2026-12", reason: "حضور منسي" }, "2027-01-08");
  s = mark(move(s, "fahd", "2027-01-09"), id, true, "2027-01-09T12:00:00Z");
  const december = (x: State) => { const then = monthOwnership(x, "2026-12"); return people.map((o) => horseAccount(then, then.horses[0], "2026-12-31", undefined, o.id).charged); };
  assert.deepEqual(december(s), [200, 0, 0]);
  const after = move(s, "nasser", "2027-01-10");
  assert.deepEqual(december(after), [200, 0, 0]);
  assert.deepEqual(owed(after, "2027-01-10"), { fahd: none, saad: none, nasser: [200, 200, 0] });
  assert.deepEqual(owed(run(after, "finance.reclose", { month: "2026-12" }, "2027-01-11"), "2027-01-11"), { fahd: none, saad: none, nasser: [200, 200, 0] });
});
