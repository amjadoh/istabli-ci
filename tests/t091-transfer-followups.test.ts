// إسطبلي (T-091، متابعة نقل الملكية D-021، قرارات أمجد ٢١ ديسمبر G-07 وG-09):
//   G-07 «ينتقل اللي عليه بس، والمسدد يبقى عند القديم».  G-09 مقدّمة القديم «تبقى للقديم ويصفّيها مالك الإسطبل».
import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, visibleState, type Actor, type State } from "../functions/src/domain";
import { applyNow as applyCommand } from "./ownership";
import { horseAccount, accountRevision, ownerPeriodsOf, ALL_OWNERS } from "../functions/src/accounts";
import { needs } from "../functions/src/operate-needs";
import { bookingEvent, bookingTransition, pushMessage } from "../functions/src/push-events";
import { bookingOwnerChanged } from "../functions/src/service-commands";
import { accountingStartShift } from "../functions/src/accounting-start-shift";
import { ownerTransferNeed } from "../functions/src/owner-transfer";
import { ownerChangeWarning, ownerTransferPendingNotice } from "../src/billing-start";
import { readFileSync } from "node:fs";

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

const oldOwner: Actor = { uid: "u1", role: "owner", displayName: "فهد", ownerRecordId: "o1" };
const ride = { id: "ride", kind: "booking", name: "ركوب", description: "", visitorPrice: 200, ownerPrice: 200, ownerFree: false, active: true,
  duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "16:00", to: "20:00", capacity: 2, policy: { freeHours: 12, noShow: "percent", percent: 50 } };
function withBookings() {
  const s = stable("full_month");
  s.services = [structuredClone(ride)];
  const booking = (id: string, status: string, date: string) => ({ id, who: "owner", horseId: H, horseName: "نجمة", ownerId: "o1", ownerName: "فهد", status, price: 200,
    date, time: "17:00", duration: 60, serviceId: "ride", serviceName: "ركوب", policy: ride.policy, createdBy: "u1" });
  s.bookings = [booking("t091_b1", "confirmed", "2026-11-20"), booking("t091_b2", "pending", "2026-11-22")];
  s.bookingSlots = [{ id: "ride_2026-11-20", serviceId: "ride", date: "2026-11-20", counts: { "17:00": 1 } }, { id: "ride_2026-11-22", serviceId: "ride", date: "2026-11-22", counts: { "17:00": 1 } }];
  return s;
}
const book = (s: State, id: string) => s.bookings.find((b) => b.id === id)!;
const act = (s: State, a: Actor, action: string, id: string, data: Record<string, unknown>, now: string) =>
  applyCommand(s, a, { action, id, requestId: "t091_b" + ++seq, data }, now);

test("T-091 حجوزات: الطلب المعلّق للمالك القديم يُلغى عند النقل بلا رسوم ويُبلَّغ به، في «keep» و«move»", () => {
  for (const choice of ["keep", "move"]) {
    const before = withBookings(), s = transfer(before, choice, "2026-11-15");
    const b = book(s, "t091_b2");
    assert.deepEqual([b.status, b.cancelledByStaff, b.ownerTransferred, b.ownerId], ["cancelled", true, true, "o1"], choice);
    assert.ok(!b.fee);
    const slot = s.bookingSlots.find((x) => x.date === "2026-11-22");
    if (slot) assert.equal(slot.counts["17:00"], 0, "الموعد تحرّر");
    assert.equal(bookingTransition(book(before, "t091_b2"), b), "booking_cancelled");
    const event = bookingEvent("booking_cancelled", "stable", b.id, b);
    assert.equal(event.ownerId, "o1", "الإشعار للمالك القديم");
    assert.match(JSON.stringify(pushMessage(event, "u1", "tag")), /نُقلت ملكية «نجمة»، فأُلغي طلب حجزك \(ركوب، 22\/11\/2026\) بلا رسوم\./);
  }
});

test("T-091 حجوزات «keep»: الحجز المؤكد يبقى للمالك القديم: يلغيه ويغيّر موعده، ورسوم إلغائه المتأخر على كشفه هو، وإشعاره له", () => {
  const s = transfer(withBookings(), "keep", "2026-11-15");
  const b = book(s, "t091_b1");
  assert.deepEqual([b.status, b.ownerId, b.keptWithOwner], ["confirmed", "o1", true]);
  assert.equal(bookingOwnerChanged(visibleState(s, oldOwner), b), false, "واجهة المالك القديم تعرض «إلغاء» و«تغيير الموعد»");
  assert.equal(bookingEvent("booking_moved", "stable", b.id, b).ownerId, "o1");
  // المالك الجديد لا يلغيه.
  assert.throws(() => act(s, newOwner, "booking.cancel", b.id, { expectedFee: 0 }, at("2026-11-16")), /يمكنك إلغاء حجوزاتك فقط/);
  // القديم يلغيه مبكرًا بلا رسوم.
  const early = act(s, oldOwner, "booking.cancel", b.id, { expectedFee: 0 }, at("2026-11-16"));
  assert.equal(book(early, b.id).status, "cancelled");
  // ويغيّر موعده، فيعود للمراجعة، وتؤكده الإدارة (كان التأكيد يُرفض: «تغيّر مالك الخيل»).
  let moved = act(s, oldOwner, "booking.move", b.id, { date: "2026-11-21", time: "18:00" }, at("2026-11-16"));
  assert.deepEqual([book(moved, b.id).date, book(moved, b.id).status], ["2026-11-21", "pending"]);
  moved = act(moved, admin, "booking.review", b.id, { decision: "confirm" }, at("2026-11-17"));
  assert.equal(book(moved, b.id).status, "confirmed");
  // إلغاء متأخر (قبل الموعد بأقل من 12 ساعة): الرسوم 100 على كشف القديم وحده.
  const late = act(s, oldOwner, "booking.cancel", b.id, { expectedFee: 100 }, "2026-11-20T10:00:00Z");
  assert.equal(book(late, b.id).status, "late_cancelled");
  const fee = (owner?: string) => horseAccount(late, horse(late), "2026-11-30", undefined, owner).items.filter((x) => x.kind === "service").map((x) => x.amount);
  assert.deepEqual([fee("o1"), fee()], [[100], []]);
});

test("T-091 حجوزات «move»: الحجز المؤكد ينتقل للمالك الجديد، والقديم لا يلغيه", () => {
  const s = transfer(withBookings(), "move", "2026-11-15");
  const b = book(s, "t091_b1");
  assert.deepEqual([b.status, b.ownerId, b.keptWithOwner], ["confirmed", "o2", undefined]);
  assert.throws(() => act(s, oldOwner, "booking.cancel", b.id, { expectedFee: 0 }, at("2026-11-16")), /يمكنك إلغاء حجوزاتك فقط/);
});

test("T-091 ثبات: أي تاريخ نقل وأي خيار وأي دفعة (ولو نقلين): مجموع بنود الملاك = كشف الخيل، ومجموع دفعاتهم = دفعات الخيل، وكشف الخيل لم يتغير", () => {
  const c = (n: number) => Math.round(n * 100);
  const moveTo = (s: State, ownerId: string, day: string, choice: string) => {
    const h = horse(s);
    return applyCommand(s, admin, { action: "horse.save", id: H, requestId: "t091_m" + ++seq, data: { name: h.name, ownerId, status: h.status, entryDate: h.entryDate,
      dueDate: h.dueDate, boardingFee: h.boardingFee, billingPolicy: h.billingPolicy, paymentTiming: h.paymentTiming, feeding: [], ownerTransfer: choice } }, at(day));
  };
  const HORIZON = "2027-01-31", DAY = "2027-01-15";
  let cases = 0;
  for (const policy of ["full_month", "per_day"]) for (const timing of ["end", "start"]) for (const c1 of ["move", "keep"]) for (const c2 of ["move", "keep"])
    for (const d1 of ["2026-10-02", "2026-10-31", "2026-11-01", "2026-11-15", "2026-12-20"]) for (const d2 of ["", "2026-12-25"]) for (const prepay of [0, 333.33, 1000, 2600]) {
      let s = stable(policy, timing);
      s.owners.push({ id: "o3", displayName: "ناصر" });
      if (prepay) s = pay(s, prepay, d1);
      const before = horseAccount(s, horse(s), DAY, HORIZON, ALL_OWNERS).items.map((x) => [x.id, x.amount]);
      s = moveTo(s, "o2", d1, c1);
      if (d2) s = moveTo(s, "o3", d2, c2);
      const label = `${policy} ${timing} ${c1}@${d1} ${c2}@${d2} ${prepay}`;
      const whole = horseAccount(s, horse(s), DAY, HORIZON, ALL_OWNERS);
      assert.deepEqual(whole.items.map((x) => [x.id, x.amount]), before, label);
      const owners = [undefined, ...new Set(ownerPeriodsOf(s, horse(s)).map((p) => String(p.ownerId)).filter((x) => x !== String(horse(s).ownerId)))];
      const views = owners.map((o) => horseAccount(s, horse(s), DAY, HORIZON, o));
      assert.equal(views.reduce((n, v) => n + v.items.reduce((m, x) => m + c(x.amount), 0), 0), whole.items.reduce((m, x) => m + c(x.amount), 0), label);
      assert.equal(views.reduce((n, v) => n + c(v.paid), 0), c(whole.paid), label);
      // G-09: ما دفعه القديم لا ينقص ما على غيره إلا بقدر بنوده هو: متبقي الملاك + مقدّماتهم متوازن مع كشف الخيل.
      assert.equal(views.reduce((n, v) => n + c(v.outstanding) - c(v.credit), 0), c(whole.outstanding) - c(whole.credit), label);
      // والمالك الجديد يحسب كشفه من وثيقة الخيل وحدها (بلا مجموعة الفترات) بالرقم نفسه.
      const blind = { ...s, ownerPeriods: [] };
      assert.deepEqual(horseAccount(blind, horse(s), DAY, HORIZON).items.map((x) => [x.id, x.amount]), views[0].items.map((x) => [x.id, x.amount]), label);
      cases++;
    }
  assert.equal(cases, 640);
});

test("T-091 (مراجعة) نقلان: حجز بقي باسم المالك الأول («keep») لا يتبع النقل الثاني: يبقى باسمه ورسومه على كشفه، ولا يُعدّ في سؤال النقل الثاني", () => {
  const moveTo = (s: State, ownerId: string, day: string, choice: string) => {
    const h = horse(s);
    return applyCommand(s, admin, { action: "horse.save", id: H, requestId: "t091_n" + ++seq, data: { name: h.name, ownerId, status: h.status, entryDate: h.entryDate,
      dueDate: h.dueDate, boardingFee: h.boardingFee, billingPolicy: h.billingPolicy, paymentTiming: h.paymentTiming, feeding: [], ownerTransfer: choice } }, at(day));
  };
  const start = withBookings();
  start.owners.push({ id: "o3", displayName: "ناصر" });
  start.bookings = start.bookings.filter((b) => b.id === "t091_b1").map((b) => ({ ...b, date: "2026-12-28" }));
  start.bookingSlots = [{ id: "ride_2026-12-28", serviceId: "ride", date: "2026-12-28", counts: { "17:00": 1 } }];
  const first = moveTo(start, "o2", "2026-11-15", "keep");
  assert.deepEqual([book(first, "t091_b1").ownerId, book(first, "t091_b1").keptWithOwner], ["o1", true]);
  // سعد (المالك الثاني) ليس له حجز: سؤال نقله لا يعدّ حجز فهد.
  assert.equal(ownerTransferNeed(first, horse(first), "2026-12-10").bookings, 0);
  for (const choice of ["keep", "move"]) {
    let s = moveTo(first, "o3", "2026-12-10", choice);
    assert.deepEqual([book(s, "t091_b1").ownerId, book(s, "t091_b1").status], ["o1", "confirmed"], choice + ": الحجز يبقى باسم فهد");
    assert.deepEqual(ownerPeriodsOf(s, horse(s)).filter((p) => (p.bookingIds || []).length).map((p) => [p.ownerId, p.bookingIds]), [["o1", ["t091_b1"]]], choice);
    s = act(s, admin, "booking.attendance", "t091_b1", { attended: true }, "2026-12-28T15:00:00Z");
    const fee = (owner?: string) => horseAccount(s, horse(s), "2026-12-31", undefined, owner).items.filter((x) => x.kind === "service").map((x) => x.amount);
    assert.deepEqual([fee("o1"), fee("o2"), fee()], [[200], [], []], choice + ": رسوم الجلسة 200 على فهد وحده");
  }
});

test("T-091 (مراجعة) خصوصية: وثيقة خيل قديمة عليها ownerPeriods تُنقل للمجموعة مع أول أمر يقرأ الخيل (دفعة أو حفظ عادي)، لا عند نقل الملكية التالي فقط", () => {
  const s = transfer(stable("full_month"), "keep", "2026-11-15");
  const legacy = structuredClone(s);
  legacy.horses[0].ownerPeriods = legacy.ownerPeriods[0].periods;
  delete legacy.horses[0].priorOwnerShares;
  legacy.ownerPeriods = [];
  assert.ok(JSON.stringify(visibleState(legacy, newOwner).horses).includes("فهد"), "الشكل القديم يكشف اسم المالك القديم للجديد");
  const h = horse(legacy);
  const commands: [string, State][] = [
    ["دفعة", pay(legacy, 100, "2026-12-31")],
    ["حفظ عادي", applyCommand(legacy, admin, { action: "horse.save", id: H, requestId: "t091_plain", data: { name: h.name, ownerId: "o2", status: h.status,
      entryDate: h.entryDate, dueDate: h.dueDate, boardingFee: h.boardingFee, billingPolicy: h.billingPolicy, paymentTiming: h.paymentTiming, feeding: [], notes: "ملاحظة" } }, at("2026-12-20"))],
  ];
  for (const [label, after] of commands) {
    assert.equal(horse(after).ownerPeriods, undefined, label);
    assert.deepEqual(after.ownerPeriods.map((x) => [x.id, x.periods.map((p: any) => p.ownerId)]), [[H, ["o1"]]], label);
    const mine = visibleState(after, newOwner);
    assert.ok(!JSON.stringify(mine.horses).includes("فهد") && !JSON.stringify(mine.horses).includes("o1"), label + ": وثيقة الخيل بلا بيانات المالك القديم");
    assert.deepEqual(horse(after).priorOwnerShares, horse(s).priorOwnerShares, label);
    // كشف المالك القديم لم يتغير بالنقل للمجموعة.
    assert.equal(horseAccount(after, horse(after), "2026-11-30", undefined, "o1").outstanding, horseAccount(s, horse(s), "2026-11-30", undefined, "o1").outstanding, label);
  }
});

test("T-091 (مراجعة) سؤال النقل يعدّ الحجوزات المؤكدة برسوم فقط؛ الطلب المعلّق يُلغى عند النقل، فلا يُسأل عنه ويُنبَّه بإلغائه", () => {
  // خيل ليس عليه مبلغ (يبدأ احتسابه لاحقًا) وله طلب معلّق برسوم فقط.
  let s: State = emptyState();
  s.owners = [{ id: "o1", displayName: "فهد" }, { id: "o2", displayName: "سعد" }];
  s = applyCommand(s, admin, { action: "horse.save", requestId: H, data: { name: "نجمة", ownerId: "o1", status: "boarding",
    entryDate: "2026-12-01", dueDate: "2027-01-01", boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "end", feeding: [] } }, at("2026-11-10"));
  s.services = [structuredClone(ride)];
  const booking = (id: string, status: string, date: string) => ({ id, who: "owner", horseId: H, horseName: "نجمة", ownerId: "o1", ownerName: "فهد", status, price: 200,
    date, time: "17:00", duration: 60, serviceId: "ride", serviceName: "ركوب", policy: ride.policy, createdBy: "u1" });
  s.bookings = [booking("t091_p1", "pending", "2026-12-22")];
  s.bookingSlots = [{ id: "ride_2026-12-22", serviceId: "ride", date: "2026-12-22", counts: { "17:00": 1 } }];
  const values = { ...horse(s), ownerId: "o2" };
  assert.deepEqual([ownerTransferNeed(s, horse(s), "2026-11-20").bookings, ownerTransferNeed(s, horse(s), "2026-11-20").needed], [0, false]);
  assert.equal(ownerChangeWarning(s, values, "2026-11-20", "admin"), "", "لا سؤال «ينتقل أو يبقى» لطلب معلّق وحده");
  assert.equal(ownerTransferPendingNotice(s, values), "تُلغى عند النقل طلبات الحجز المعلّقة باسم فهد (1) بلا رسوم، ويصله إشعار بذلك.");
  assert.equal(ownerTransferPendingNotice(s, horse(s)), "", "المالك لم يتغير");
  // الحفظ بلا اختيار يمر، والطلب يُلغى.
  const h = horse(s);
  const moved = applyCommand(s, admin, { action: "horse.save", id: H, requestId: "t091_pend", data: { name: h.name, ownerId: "o2", status: h.status,
    entryDate: h.entryDate, dueDate: h.dueDate, boardingFee: h.boardingFee, billingPolicy: h.billingPolicy, paymentTiming: h.paymentTiming, feeding: [] } }, at("2026-11-20"));
  assert.deepEqual([horse(moved).ownerId, book(moved, "t091_p1").status, book(moved, "t091_p1").ownerTransferred], ["o2", "cancelled", true]);
  // مع حجز مؤكد برسوم: العدّ 1 (المؤكد وحده)، والتنبيه عن المعلّق يبقى.
  s.bookings.push(booking("t091_c1", "confirmed", "2026-12-23"));
  assert.deepEqual([ownerTransferNeed(s, horse(s), "2026-11-20").bookings, ownerTransferNeed(s, horse(s), "2026-11-20").needed], [1, true]);
  assert.match(ownerChangeWarning(s, { ...values, ownerTransfer: "move" }, "2026-11-20", "admin"), /تنتقل إلى سعد: 1 من الحجوزات القادمة برسوم/);
  assert.match(ownerTransferPendingNotice(s, values), /\(1\)/);
  assert.match(readFileSync("src/App.tsx", "utf8"), /ownerTransferPendingNotice\(state, \{ \.\.\.v, \.\.\.lockedValues \}\)/);
});
