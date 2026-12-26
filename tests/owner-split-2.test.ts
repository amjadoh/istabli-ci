// إسطبلي (T-153، الدفعة 2، P-008 وD-021): اسم مصروف المالك السابق في سند الجديد وكشفه، والحجوزات عند نقل الملكية. كل اختبار يطيح على الكود قبل الإصلاح.
// المثال: خيل «نجمة» لفهد، انتقل إلى سعد يوم 15 ديسمبر الساعة 12 ظهرًا بتوقيت الرياض (09:00Z)، وبعده إلى ناصر في بعض الحالات.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fresh } from "./ownership";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { applyCommand, emptyState, visibleState, type Actor, type Row, type State } from "../functions/src/domain";
import { accountRevision, horseAccount } from "../functions/src/accounts";
import { bookingEvent, bookingTransition } from "../functions/src/push-events";
import * as transfer from "../functions/src/owner-transfer";
import { transferredAccountId } from "../functions/src/owner-transfer";
import { employeeWaiverAlert } from "../functions/src/alerts";
import { bookingPolicy } from "../functions/src/services";
import { ReceiptDetails } from "../src/account-ui";
import { FeeWaiverLine } from "../src/booking-confirm";
import { statementRows } from "../src/statement-export";

const EXPENSE_BEFORE_TRANSFER: string = (transfer as any).EXPENSE_BEFORE_TRANSFER ?? "مصروف على الخيل قبل انتقاله إليك";
const H = "najma_horse", admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const eye = (id: string): Actor => ({ uid: "u_" + id, role: "owner", displayName: id, ownerRecordId: id });
const people = ["fahd:فهد", "saad:سعد", "nasser:ناصر"].map((x) => ({ id: x.split(":")[0], displayName: x.split(":")[1] }));
let n = 0;
const run = (s: State, action: string, data: Record<string, any>, now: string, id?: string, who = admin) =>
  applyCommand(s, who, { action, id, requestId: `split2_req_${++n}`, data: fresh(s, data) }, now.length === 10 ? now + "T09:00:00Z" : now);
const form = (ownerId: string) => ({ name: "نجمة", ownerId, status: "boarding", entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: 0, billingPolicy: "full_month", paymentTiming: "end", feeding: [] });
const base = (): State => applyCommand({ ...emptyState(), owners: people as any } as State, admin, { action: "horse.save", requestId: H, data: form("fahd") }, "2026-12-01T06:00:00Z");
const move = (s: State, ownerId: string, now: string, ownerTransfer?: string) => run(s, "horse.save", { ...form(ownerId), dueDate: s.horses[0].dueDate, ...(ownerTransfer ? { ownerTransfer } : {}) }, now, H);
const pay = (s: State, amount: number, day: string) => run(s, "income.pay", { paymentType: "partial", periods: [], amount, paidAt: day, method: "cash", expectedRevision: accountRevision(s, s.horses[0]) }, day, H);
const owed = (s: State, day: string) => Object.fromEntries(people.map((o) => [o.id, horseAccount(s, s.horses[0], day, undefined, o.id).items.reduce((sum, x) => sum + Math.round(x.amount * 100), 0) / 100]));
const last = (s: State): Row => s.activities.filter((x) => String(x.id).startsWith("split2_req_")).at(-1)!;
const saved = (s: State, who: string) => s.activities.find((x) => x.id === transferredAccountId(H, who))!;
const names = (rows: Row[]) => rows.map((x) => x.name);

/* ---------- اسم المصروف المنقول ---------- */
const treat = (s: State, name: string, day: string, now = day, extra: object = {}) => run(s, "expense.save",
  { name, cost: 100, frequency: "once", expenseKind: "operating", expenseCategory: "other", chargedTo: "owner", allocationScope: "selected", horseIds: [H], incurredAt: day, ...extra }, now);
test("سند سعد لعلاج انتقل إليه: الاسم محايد، والمبلغ والتاريخ كما هما؛ والتصحيح يبقيه", () => {
  const s = pay(move(treat(base(), "علاج فهد", "2026-12-10"), "saad", "2026-12-15", "move"), 100, "2026-12-16"), receipt = s.income.at(-1)!;
  assert.deepEqual([receipt.ownerId, names(receipt.allocations), names(receipt.expenseShares), receipt.allocations[0].amount], ["saad", [EXPENSE_BEFORE_TRANSFER], [EXPENSE_BEFORE_TRANSFER], 100]);
  const fixed = run(s, "income.correct", { reason: "طريقة الدفع", paymentType: "partial", periods: [], amount: 100, paidAt: "2026-12-16", method: "bank", expectedRevision: accountRevision(s, s.horses[0]) }, "2026-12-17", receipt.id);
  assert.doesNotMatch(JSON.stringify(fixed.income), /علاج فهد/);
  assert.equal(owed(fixed, "2026-12-17").saad, 100);
});
test("كشف سعد المحفوظ بعد نقل ثانٍ محايد، وكشف فهد باسم مصروفه؛ ورجوع الخيل لفهد يعيد الاسم الأصلي في سنده", () => {
  for (const choice of ["keep", "move"]) {
    // 40.00 سددها فهد فبقيت في كشفه، و60.00 على سعد.
    const first = move(pay(treat(base(), "علاج فهد", "2026-12-10"), 40, "2026-12-11"), "saad", "2026-12-15", "move"), own = treat(first, "علاج سعد", "2026-12-16");
    const s = move(own, "nasser", "2026-12-20", choice === "keep" ? "keep" : "move"), paid = choice === "keep" ? s : move(pay(own, 160, "2026-12-17"), "nasser", "2026-12-20", "move");
    assert.deepEqual(names(saved(paid, "saad").items), [EXPENSE_BEFORE_TRANSFER, "علاج سعد"], choice);
    assert.deepEqual(names(saved(paid, "fahd").items), ["علاج فهد"], choice);
  }
  const back = pay(move(move(treat(base(), "علاج فهد", "2026-12-10"), "saad", "2026-12-15", "move"), "fahd", "2026-12-18", "move"), 100, "2026-12-19");
  assert.deepEqual(names(back.income.at(-1)!.allocations), ["علاج فهد"]);
});
test("علاج صباح يوم النقل محايد لسعد، ومنسي من أيام فهد: باسمه في كشف فهد، ومحايد لو حُمّل على سعد", () => {
  const morning = pay(move(treat(base(), "علاج فهد", "2026-12-15", "2026-12-15T06:00:00Z"), "saad", "2026-12-15T09:00:00Z", "move"), 100, "2026-12-16");
  assert.deepEqual(names(morning.income.at(-1)!.allocations), [EXPENSE_BEFORE_TRANSFER]);
  const moved = move(base(), "saad", "2026-12-15"), forgotten = (billedOwner: string) => treat(moved, "علاج فهد", "2026-12-10", "2026-12-16", { billedOwner });
  assert.deepEqual(names(saved(forgotten("previous"), "fahd").items), ["علاج فهد"]);
  assert.deepEqual(names(pay(forgotten("current"), 100, "2026-12-17").income.at(-1)!.allocations), [EXPENSE_BEFORE_TRANSFER]);
});
test("الإدارة ترى الاسم الأصلي في السند من وثيقة المصروف، ومالك الخيل المحايد؛ وكشف سعد الذي تصدّره الإدارة محايد", () => {
  const s = pay(move(treat(base(), "علاج فهد", "2026-12-10"), "saad", "2026-12-15", "move"), 100, "2026-12-16"), receipt = s.income.at(-1)!;
  const shown = (expenses: Row[]) => renderToStaticMarkup(createElement(ReceiptDetails, { receipt, expenses }));
  assert.match(shown(s.expenses), /علاج فهد/);
  assert.match(shown(visibleState(s, eye("saad")).expenses), new RegExp(EXPENSE_BEFORE_TRANSFER));
  const rows = JSON.stringify(statementRows(s, "saad", "2026-12-20"));
  assert.match(rows, new RegExp(EXPENSE_BEFORE_TRANSFER)); assert.doesNotMatch(rows, /علاج فهد/);
});

/* ---------- الحجوزات ---------- */
const RIDE = { kind: "booking", name: "ركوب", description: "", visitorPrice: 150, ownerPrice: 200, ownerFree: false, duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6],
  from: "16:00", to: "19:00", capacity: 3, policy: { freeHours: 12, noShow: "full", percent: 0 } };
function booked(date: string) {
  const s = run(base(), "service.save", RIDE, "2026-12-02", "ride_service"), policy = bookingPolicy(s.services[0], 200, "owner").text;
  const next = run(s, "booking.create", { who: "owner", horseId: H, serviceId: s.services[0].id, date, time: "17:00", acceptPolicy: true, expectedPrice: 200, expectedPolicy: policy }, "2026-12-03");
  return { s: next, id: String(next.bookings[0].id) };
}
const ridden = (attended: boolean) => { const { s, id } = booked("2026-12-05"); return { s: run(s, "booking.attendance", { attended }, "2026-12-05T17:00:00Z", id), id }; };
const mine = (s: State, who: string) => visibleState(s, eye(who)).bookings.map((b) => b.ownerId);
const waive = (s: State, id: string, day: string, undo = false) => run(s, "booking.fee.waive", { reason: "اتفاق مع فهد", ...(undo ? { undo: true } : {}) }, day, id);
test("ركوب 200.00 حضره فهد وسدد منه 80.00: في «ينتقل» الحجز باسم فهد، و120.00 على سعد؛ والنقل الثاني لا يغيّر صاحبه", () => {
  const { s, id } = ridden(true), moved = move(pay(s, 80, "2026-12-10"), "saad", "2026-12-15", "move");
  assert.deepEqual(owed(moved, "2026-12-15"), { fahd: 80, saad: 120, nasser: 0 });
  for (const x of [moved, move(moved, "nasser", "2026-12-20", "keep"), move(moved, "nasser", "2026-12-20", "move")]) {
    assert.deepEqual([mine(x, "fahd"), mine(x, "saad"), mine(x, "nasser")], [["fahd"], [], []]);
    assert.deepEqual(x.bookings.find((b) => b.id === id), { ...s.bookings[0], moneyMoved: true }, "وثيقة الحجز كما هي، ومعها علامة بلا اسم أن مبلغها انتقل (T-157)");
  }
  assert.deepEqual(owed(move(moved, "nasser", "2026-12-20", "keep"), "2026-12-20"), { fahd: 80, saad: 120, nasser: 0 });
});
test("حجز قادم في «ينتقل»: باسم سعد بحقول محددة وسجل جديد، بلا اسم فهد ولا حسابه ولا موعده السابق؛ والأصل في فترات الملاك", () => {
  const { s, id } = booked("2026-12-20");
  let x = run(s, "booking.move", { date: "2026-12-21", time: "18:00" }, "2026-12-04", id, eye("fahd"));
  x = run(x, "booking.review", { decision: "confirm" }, "2026-12-05", id);
  const before = x.bookings[0], after = move(x, "saad", "2026-12-15", "move"), b = after.bookings[0];
  assert.match(JSON.stringify(before), /fahd/);
  assert.doesNotMatch(JSON.stringify(b), /fahd|فهد|2026-12-20|2026-12-0/);
  assert.deepEqual([b.ownerId, b.ownerName, b.horseId, b.serviceName, b.date, b.time, b.duration, b.price, b.status, b.history.length], ["saad", "سعد", H, "ركوب", "2026-12-21", "18:00", 60, 200, "confirmed", 1]);
  assert.deepEqual(b.policy, before.policy);
  assert.deepEqual(after.ownerPeriods[0].bookings, [before]);
  assert.equal(bookingTransition(before, b), undefined, "لا إشعار حجز بسبب النقل");
  assert.deepEqual([mine(after, "fahd"), mine(after, "saad")], [[], ["saad"]]);
  // سعد يلغيه بنفسه كأي حجز له.
  assert.equal(run(after, "booking.cancel", { expectedFee: 0 }, "2026-12-16", id, eye("saad")).bookings[0].status, "cancelled");
  // و«يبقى»: لفهد كما كان.
  const kept = move(x, "saad", "2026-12-15", "keep");
  assert.deepEqual([kept.bookings[0].ownerId, kept.bookings[0].keptWithOwner, kept.bookings[0].history], ["fahd", true, before.history]);
});
test("موعد فات ولم يُسجَّل حضوره: يبقى باسم فهد، وتسجيل «لم يحضر» بعد «ينتقل» مبلغه وسطره لسعد؛ وفي «يبقى» لفهد", () => {
  for (const [choice, who] of [["move", "saad"], ["keep", "fahd"]]) {
    const { s, id } = booked("2026-12-14"), moved = move(s, "saad", "2026-12-15", choice), after = run(moved, "booking.attendance", { attended: false }, "2026-12-16", id);
    assert.deepEqual([after.bookings[0].ownerId, owed(after, "2026-12-16")[who], last(after).ownerId, last(after).amount], ["fahd", 200, who, 200], choice);
  }
});
/** ما يقرؤه المالكان من أثر إلغاء واحد: الحجز، ووثيقة الخيل، وسطر السجل. */
const traces = (s: State) => JSON.stringify([s.bookings, s.horses, s.activities]);
test("إلغاء مبلغ صار على سعد من حجز فهد: السطر لسعد بمبلغه، بلا إشعار لفهد، والسبب للإدارة وحدها", () => {
  for (const undo of [false, true]) {
    const { s, id } = ridden(undo), moved = move(s, "saad", "2026-12-15", "move"), after = waive(moved, id, "2026-12-16", undo), b = after.bookings[0], note = undo ? b.attendanceUndone : b.feeWaiver;
    assert.deepEqual([b.ownerId, owed(after, "2026-12-16"), last(after).ownerId, last(after).amount], ["fahd", { fahd: 0, saad: 0, nasser: 0 }, "saad", 200]);
    assert.deepEqual([note.moneyMoved, note.reason, note.ownerId], [true, "", undefined]);
    assert.equal(bookingTransition(moved.bookings[0], b), undefined);
    assert.doesNotMatch(traces(after), /اتفاق مع فهد/);
    assert.deepEqual(after.ownerPeriods[0].waivers.map((x: Row) => [x.bookingId, x.reason]), [[id, "اتفاق مع فهد"]]);
    if (!undo) {
      assert.match(employeeWaiverAlert("admin", b, "موظف", "اتفاق مع فهد", "2026-12-16T09:00:00Z", "ar").body, /السبب: اتفاق مع فهد/);
      assert.doesNotMatch(renderToStaticMarkup(createElement(FeeWaiverLine, { b })), /: <|: $/);
    }
  }
});
test("إلغاء مبلغ بقي على فهد («يبقى»): له الإشعار بسببه والسطر، ووثيقة الخيل عند سعد بلا سبب", () => {
  for (const undo of [false, true]) {
    const { s, id } = ridden(undo), moved = move(s, "saad", "2026-12-15", "keep"), after = waive(moved, id, "2026-12-16", undo), kind = bookingTransition(moved.bookings[0], after.bookings[0])!, event = bookingEvent(kind, "st", id, after.bookings[0]);
    assert.deepEqual([kind, event.ownerId, event.reason, last(after).ownerId, last(after).amount], [undo ? "attendance_undone" : "fee_waived", "fahd", "اتفاق مع فهد", "fahd", 200]);
    assert.doesNotMatch(JSON.stringify([after.horses, visibleState(after, eye("saad"))]), /اتفاق مع فهد/);
  }
});
test("إلغاء مبلغ مقسوم بين فهد وسعد: السطر لسعد بلا مبلغ، وبلا إشعار", () => {
  const { s, id } = ridden(false), paid = pay(s, 80, "2026-12-10"), moved = move(paid, "saad", "2026-12-15", "move");
  const open = run(moved, "income.void", { reason: "شيك مرتجع", expectedRevision: accountRevision(moved, moved.horses[0]) }, "2026-12-16", paid.income[0].id);
  assert.deepEqual(owed(open, "2026-12-16"), { fahd: 80, saad: 120, nasser: 0 });
  const after = waive(open, id, "2026-12-17");
  assert.deepEqual([last(after).ownerId, "amount" in last(after), bookingTransition(open.bookings[0], after.bookings[0])], ["saad", false, undefined]);
});
