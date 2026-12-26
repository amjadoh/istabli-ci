// إسطبلي (T-153، مراجعة الدفعة 2، P-008 وP-031 وD-021 وD-118 وD-121 وD-138 بند 6): كل اختبار مثال مراجعة بأرقامه، يطيح على الكود قبل الإصلاح.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fresh } from "./ownership";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { applyCommand, emptyState, visibleState, type Actor, type Row, type State } from "../functions/src/domain";
import { accountRevision, horseAccount } from "../functions/src/accounts";
import { bookingTransition } from "../functions/src/push-events";
import { ATTENDANCE_CHANGED } from "../functions/src/service-commands";
const OWNERSHIP_CHANGED = "انتقل الخيل إلى مالك آخر بعد فتح هذه الشاشة";
import { EXPENSE_BEFORE_TRANSFER, transferredAccountId } from "../functions/src/owner-transfer";
import { bookingPolicy } from "../functions/src/services";
import { HorseAccount } from "../src/account-ui";
import * as confirm from "../src/booking-confirm";
import { ownerChangeWarning, ownerTransferInfo, ownerTransferQuestion } from "../src/billing-start";
import { statementRows } from "../src/statement-export";
import { CareLog } from "../src/care-log";

const H = "najma_horse", admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" }, employee: Actor = { uid: "st", role: "employee", displayName: "سالم" };
const eye = (id: string, role: "owner" | "viewer" = "owner"): Actor => ({ uid: "u_" + id + role, role, displayName: id, ownerRecordId: id });
const people = ["fahd:فهد", "saad:سعد", "nasser:ناصر"].map((x) => ({ id: x.split(":")[0], displayName: x.split(":")[1] }));
let n = 0;
const run = (s: State, action: string, data: Record<string, any>, now: string, id?: string, who = admin) =>
  applyCommand(s, who, { action, id, requestId: `review2_req_${++n}`, data: fresh(s, data) }, now.length === 10 ? now + "T09:00:00Z" : now);
const form = (ownerId: string) => ({ name: "نجمة", ownerId, status: "boarding", entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: 0, billingPolicy: "full_month", paymentTiming: "end", feeding: [] });
const base = (): State => applyCommand({ ...emptyState(), owners: people as any } as State, admin, { action: "horse.save", requestId: H, data: form("fahd") }, "2026-12-01T06:00:00Z");
const move = (s: State, ownerId: string, now: string, ownerTransfer: "move" | "keep" | undefined = "move") => run(s, "horse.save", { ...form(ownerId), dueDate: s.horses[0].dueDate, ownerTransfer }, now, H);
const pay = (s: State, amount: number, now: string) => run(s, "income.pay", { paymentType: "partial", periods: [], amount, paidAt: now.slice(0, 10), method: "cash", expectedRevision: accountRevision(s, s.horses[0]) }, now, H);
const voidPay = (s: State, now: string) => run(s, "income.void", { reason: "شيك مرتجع", expectedRevision: accountRevision(s, s.horses[0]) }, now, s.income.at(-1)!.id);
const accountOf = (s: State, who: string, day: string) => horseAccount(s, s.horses[0], day, undefined, who);
/** ما على كل مالك (محمّل، متبقٍّ، دفعة مقدّمة). والمالك الحالي يراه نفسه من وثيقة خيله وحدها. */
const owed = (s: State, day: string) => {
  const current = String(s.horses[0].ownerId), his = visibleState(s, eye(current));
  assert.deepEqual(horseAccount(his, his.horses[0], day).items.map((x) => [x.id, x.amount]), accountOf(s, current, day).items.map((x) => [x.id, x.amount]), "جهاز المالك الحالي كالإدارة");
  return Object.fromEntries(people.map((o) => [o.id, accountOf(s, o.id, day)]).map(([id, a]: any) => [id, [a.charged, a.outstanding, a.credit]]));
};
const none = [0, 0, 0], last = (s: State): Row => s.activities.filter((x) => String(x.id).startsWith("review2_req_")).at(-1)!;
const treat = (s: State, name: string, day: string, now = day, extra: object = {}) => run(s, "expense.save",
  { name, cost: 100, frequency: "once", expenseKind: "operating", expenseCategory: "other", chargedTo: "owner", allocationScope: "selected", horseIds: [H], incurredAt: day, ...extra }, now);
const plain = (html: string) => html.replace(/[⁦-⁩]/g, "");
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

/** صندوق الإلغاء كما في بطاقة الموظف: نصه، وما يرسله زره. */
async function box(s: State, id: string, undo: boolean, today: string) {
  const sent: Row[] = [], Box = (undo ? confirm.UndoAttendanceBox : confirm.WaiveFeeBox) as any;
  const b = s.bookings.find((x) => x.id === id)!, props = { b, state: s, today, seen: (confirm as any).bookingSeen?.(s, b, today), reason: "اتفاق مع فهد", onReason: () => {}, onClose: () => {}, act: async (_a: string, _id: string, data: Row) => { sent.push(data); return true; } };
  const text = plain(renderToStaticMarkup(createElement(Box, props))), buttons: any[] = [];
  const walk = (x: any): void => { if (Array.isArray(x)) x.forEach(walk); else if (x?.props) { if (x.type === "button") buttons.push(x); walk(x.props.children); } };
  walk(Box(props)); await buttons.at(-1).props.onClick();
  return { text, data: sent[0] as Record<string, any> };
}

test("1: علاج فهد 100.00 انتقل إلى سعد وسدد منه 45.67: شاشة سعد ووكيله وملفه وسجل خيله بالاسم المحايد", () => {
  const moved = move(treat(base(), "علاج فهد", "2026-12-10"), "saad", "2026-12-15"), paid = pay(moved, 45.67, "2026-12-16");
  for (const s of [moved, paid]) for (const role of ["owner", "viewer"] as const) {
    const his = visibleState(s, eye("saad", role)), shown = plain(renderToStaticMarkup(createElement(HorseAccount, { state: his, horse: his.horses[0], canPay: false, onPay: async () => {} })));
    const file = JSON.stringify(statementRows(his, "saad", "2026-12-20"));
    for (const text of [shown, file]) { assert.doesNotMatch(text, /علاج فهد/); assert.match(text, new RegExp(EXPENSE_BEFORE_TRANSFER)); }
  }
  assert.deepEqual(accountOf(paid, "saad", "2026-12-16").items.filter((x) => x.kind === "expense").map((x) => [x.amount, x.paid, x.remaining]), [[100, 45.67, 54.33]]);
  assert.match(renderToStaticMarkup(createElement(HorseAccount, { state: paid, horse: paid.horses[0], canPay: true, onPay: async () => {} })), /علاج فهد/, "الإدارة ترى الأصلي");
});
test("2: طلب إلغاء فُتح قبل النقل وأُرسل بعده يُرفض: 200.00 تبقى على سعد", async () => {
  for (const undo of [true, false]) {
    const { s, id } = ridden(undo), old = await box(s, id, undo, "2026-12-14"), moved = move(s, "saad", "2026-12-15");
    assert.throws(() => run(moved, "booking.fee.waive", old.data, "2026-12-15T10:00:00Z", id, employee), (e: Error) => [ATTENDANCE_CHANGED, OWNERSHIP_CHANGED].some((x) => e.message.includes(x)), String(undo));
    assert.deepEqual(owed(moved, "2026-12-15"), { fahd: none, saad: [200, 200, 0], nasser: none });
    // أُعيد فتحه بعد النقل: يُقبل، ونقل ثانٍ بعده يُبطله كذلك.
    const again = await box(moved, id, undo, "2026-12-15");
    assert.deepEqual(owed(run(moved, "booking.fee.waive", again.data, "2026-12-15T10:00:00Z", id, employee), "2026-12-15").saad, none);
    assert.throws(() => run(move(moved, "nasser", "2026-12-16"), "booking.fee.waive", again.data, "2026-12-16T10:00:00Z", id, employee), (e: Error) => [ATTENDANCE_CHANGED, OWNERSHIP_CHANGED].some((x) => e.message.includes(x)));
  }
});
test("3: مصروف منسي من أيام فهد حُمّل على سعد ثم رجع الخيل لفهد: محايد في سنده وكشفه وملفه وسجل العلاج", () => {
  for (const closed of [false, true]) {
    const at = (day: string) => (closed ? "2027-01-" : "2026-12-") + day;
    let s = base();
    if (closed) s = run(s, "finance.rollover", {}, "2026-12-02");
    if (closed) s = run(s, "finance.rollover", {}, at("08"));
    s = move(s, "saad", at("09"));
    s = treat(s, "مصاريف على سعد", "2026-12-04", at("11"), { billedOwner: "current", ...(closed ? { countedMonth: "2027-01" } : {}) });
    assert.equal(s.expenses[0].originalDate, closed ? "2026-12-04" : undefined);
    s = pay(move(s, "fahd", at("15")), 90.23, at("16"));
    assert.deepEqual(owed(s, at("16")).fahd, [100, 9.77, 0]);
    const his = visibleState(s, eye("fahd")), seen = [JSON.stringify(s.income), JSON.stringify(statementRows(s, "fahd", at("20"))), JSON.stringify(statementRows(his, "fahd", at("20"))),
      renderToStaticMarkup(createElement(CareLog, { state: his, horse: his.horses[0], staff: false })),
      JSON.stringify(move(s, "nasser", at("20"), "keep").activities.find((x) => x.id === transferredAccountId(H, "fahd")))];
    for (const text of seen) assert.doesNotMatch(text, /مصاريف على سعد/);
    assert.match(renderToStaticMarkup(createElement(CareLog, { state: s, horse: s.horses[0], staff: true })), /مصاريف على سعد/);
  }
});
test("4: رجع الخيل لفهد ثم انتقل إلى ناصر: الحجز القادم ورسومه 200.00 على ناصر، والأثر محفوظ للإدارة", () => {
  for (const kind of ["cancel", "no_show"]) {
    const { s, id } = booked("2026-12-20"), back = move(move(s, "saad", "2026-12-07", "keep"), "fahd", "2026-12-09"), sold = move(back, "nasser", "2026-12-10");
    assert.equal(sold.bookings[0].ownerId, "nasser");
    const after = kind === "cancel" ? run(sold, "booking.cancel", { expectedFee: 200 }, "2026-12-20T13:00:00Z", id, eye("nasser")) : mark(sold, id, false, "2026-12-20T17:00:00Z");
    assert.deepEqual(owed(after, "2026-12-20"), { fahd: none, saad: none, nasser: [200, 200, 0] }, kind);
    assert.deepEqual([last(after).ownerId, last(after).amount], ["nasser", 200], kind);
    if (kind === "no_show") assert.equal(bookingTransition(after.bookings[0], waive(after, id, "2026-12-21").bookings[0]), "fee_waived", "ناصر صاحب الحجز والمبلغ: يصله الإلغاء");
    assert.match(JSON.stringify(sold.ownerPeriods[0].periods[0]), new RegExp(id), "الفترة الأولى تذكر الحجز");
  }
  // موعد فات ولم يُسجَّل: الحجز باسم فهد، ومبلغه يتبع «ينتقل» (D-021).
  const past = booked("2026-12-08"), due = move(move(move(past.s, "saad", "2026-12-07", "keep"), "fahd", "2026-12-09"), "nasser", "2026-12-10");
  assert.deepEqual([due.bookings[0].ownerId, owed(mark(due, past.id, false, "2026-12-11"), "2026-12-11")], ["fahd", { fahd: none, saad: none, nasser: [200, 200, 0] }]);
  // سُجّل حضوره بعد رجوع الخيل لفهد وسدد منه 80.14: ينتقل الباقي وحده (D-118).
  const own = booked("2026-12-10"), mine = pay(mark(move(move(own.s, "saad", "2026-12-07", "keep"), "fahd", "2026-12-09"), own.id, true, "2026-12-10T17:00:00Z"), 80.14, "2026-12-11");
  assert.deepEqual(owed(move(mine, "nasser", "2026-12-12"), "2026-12-12"), { fahd: [80.14, 0, 0], saad: none, nasser: [119.86, 119.86, 0] });
  // و«يبقى» في البيع الأخير: على فهد.
  const { s, id } = booked("2026-12-20"), kept = move(move(move(s, "saad", "2026-12-07", "keep"), "fahd", "2026-12-09"), "nasser", "2026-12-10", "keep");
  assert.deepEqual(owed(mark(kept, id, false, "2026-12-20T17:00:00Z"), "2026-12-20"), { fahd: [200, 200, 0], saad: none, nasser: none });
});
test("5: جلسة 200.00 مقسومة أُلغيت ثم سُجّلت «لم يحضر» بعد بيع ثانٍ «يبقى»: 200.00 على سعد وناصر صفر، قبل البيع أُلغيت أو بعده", () => {
  for (const undoFirst of [true, false]) {
    const { s, id } = ridden(true), split = move(pay(s, 80.14, "2026-12-06"), "saad", "2026-12-15");
    assert.deepEqual(owed(split, "2026-12-15"), { fahd: [80.14, 0, 0], saad: [119.86, 119.86, 0], nasser: none });
    const undo = (x: State, day: string) => waive(voidPay(x, day), id, day, true);
    const sold = undoFirst ? move(undo(split, "2026-12-16"), "nasser", "2026-12-17", "keep") : undo(move(split, "nasser", "2026-12-17", "keep"), "2026-12-18");
    assert.deepEqual(owed(sold, "2026-12-18"), { fahd: none, saad: none, nasser: none });
    const after = mark(sold, id, false, "2026-12-19");
    assert.deepEqual(owed(after, "2026-12-19"), { fahd: none, saad: [200, 200, 0], nasser: none }, String(undoFirst));
    assert.equal(last(after).ownerId, "saad");
  }
  // بلا إلغاء: كما كان، ما سدده فهد لا يُطلب من سعد (D-138، 6). ورجوع الخيل لفهد يُبقي حصته له.
  const { s } = ridden(true), kept = move(move(pay(s, 80.14, "2026-12-06"), "saad", "2026-12-15"), "nasser", "2026-12-17", "keep");
  assert.deepEqual(owed(kept, "2026-12-17"), { fahd: [80.14, 0, 0], saad: [119.86, 119.86, 0], nasser: none });
  assert.deepEqual(owed(move(kept, "fahd", "2026-12-18"), "2026-12-18"), { fahd: [80.14, 0, 0], saad: [119.86, 119.86, 0], nasser: none });
});
test("6: رسوم حجز سُجّلت وسُدد منها 80.14 ثم بيع الخيل في اليوم نفسه: 80.14 لفهد و119.86 على سعد، بلا دفعة مقدّمة", () => {
  for (const kind of ["attended", "no_show", "late"]) for (const choice of ["move", "keep"] as const) {
    const { s, id } = booked("2026-12-05");
    const charged = kind === "late" ? run(s, "booking.cancel", { expectedFee: 200 }, "2026-12-05T13:00:00Z", id, eye("fahd")) : mark(s, id, kind === "attended", "2026-12-05T17:00:00Z");
    const sold = move(pay(charged, 80.14, "2026-12-05T18:00:00Z"), "saad", "2026-12-05T19:00:00Z", choice);
    assert.deepEqual(owed(sold, "2026-12-05"), choice === "move" ? { fahd: [80.14, 0, 0], saad: [119.86, 119.86, 0], nasser: none } : { fahd: [200, 119.86, 0], saad: none, nasser: none }, kind + choice);
  }
});
test("7: تأكيد الإلغاء يذكر من يُحذف المبلغ عنه فعلًا، ويعد بإشعار حين يصدر وحده", async () => {
  for (const undo of [false, true]) {
    const { s, id } = ridden(undo), text = async (x: State) => (await box(x, id, undo, "2026-12-17")).text;
    const moved = await text(move(s, "saad", "2026-12-15")), kept = await text(move(s, "saad", "2026-12-15", "keep"));
    assert.match(moved, /200\.00 ر\.س[^<]*سعد/); assert.match(moved, /يُحفظ السبب للفريق/); assert.doesNotMatch(moved, /إشعار/);
    assert.match(kept, /فهد/); assert.match(kept, /ويصله السبب في إشعار/); assert.doesNotMatch(kept, /سعد/);
    const split = await text(voidPay(move(pay(s, 80.14, "2026-12-06"), "saad", "2026-12-15"), "2026-12-16"));
    assert.match(split, /سعد \(119\.86 ر\.س\)/); assert.match(split, /فهد \(80\.14 ر\.س\)/); assert.doesNotMatch(split, /إشعار/);
  }
});
test("8: سبب الإلغاء بعد انتقال المبلغ يظهر في بطاقة الإدارة والموظف، ولا يظهر للمالكين", () => {
  for (const undo of [false, true]) {
    const { s, id } = ridden(undo), after = waive(move(s, "saad", "2026-12-15"), id, "2026-12-16", undo), Line = (undo ? confirm.AttendanceUndoneLine : confirm.FeeWaiverLine) as any;
    const shown = (who: Actor) => { const x = visibleState(after, who); return renderToStaticMarkup(createElement(Line, { b: after.bookings[0], state: x })); };
    for (const who of [admin, employee]) assert.match(shown(who), /اتفاق مع فهد/);
    for (const who of [eye("fahd"), eye("saad")]) { assert.doesNotMatch(shown(who), /اتفاق مع فهد/); assert.match(shown(who), /أُلغي/); }
  }
});
test("9: حجز بدأ موعده ولم يُسجَّل حضوره ليس من القادمة: يبقى باسم فهد، ورسومه المحتملة على من اختير", () => {
  const { s } = booked("2026-12-14"), values = { ...s.horses[0], ...form("saad") }, info = ownerTransferInfo(s, values, "2026-12-15", "admin")!;
  assert.deepEqual([info.bookings, info.unsettled, info.needed], [0, 1, true]);
  assert.match(ownerTransferQuestion(info), /1 من الحجوزات[^؟]*لم يُسجَّل حضور/);
  const said = (choice: string) => ownerChangeWarning(s, { ...values, ownerTransfer: choice }, "2026-12-15", "admin");
  for (const choice of ["move", "keep"]) assert.doesNotMatch(said(choice), /القادمة/);
  assert.match(said("move"), /باسم فهد[^.]*سعد/); assert.match(said("keep"), /على فهد/);
  const after = move(s, "saad", "2026-12-15");
  assert.deepEqual([after.bookings[0].ownerId, owed(mark(after, after.bookings[0].id, false, "2026-12-16"), "2026-12-16").saad], ["fahd", [200, 200, 0]]);
  // قادم وفائت معًا: كل واحد في عدّه.
  const both = run(s, "booking.create", { who: "owner", horseId: H, serviceId: "ride_service", date: "2026-12-20", time: "17:00", acceptPolicy: true, expectedPrice: 200, expectedPolicy: s.bookings[0].policy.text }, "2026-12-13");
  const two = ownerTransferInfo(both, values, "2026-12-15", "admin")!;
  assert.deepEqual([two.bookings, two.unsettled], [1, 1]);
});
test("10: سطر الحضور في سجل صاحب المبلغ يذكر 200.00", () => {
  const { s, id } = booked("2026-12-14"), after = mark(move(s, "saad", "2026-12-15"), id, true, "2026-12-16");
  assert.deepEqual([last(after).ownerId, last(after).serviceName, last(after).amount], ["saad", "ركوب", 200]);
  assert.deepEqual([last(ridden(true).s).ownerId, last(ridden(true).s).amount], ["fahd", 200]);
});
