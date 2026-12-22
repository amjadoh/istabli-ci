// إسطبلي (الجولة ٣٣، المسار S: الخادم): حكم يوم الخروج (مراجعة ٥)، والطلبات المعلّقة لخيل خرج (مراجعة ٦)، ومعرّف الحساب في feeWaiver
// (مراجعة ٧)، والتاريخ في نص إشعاري الخروج وإلغاء الرسوم (مراجعة ١٠). المرجع: dl/r33-items-draft.md «من مراجعة الجولة ٣٢» وdl/r32-review.md.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { bookingPolicy, EXIT_CANCELS_BOOKING } from "../functions/src/services";
import { HORSE_LEFT_BOOKING } from "../functions/src/service-commands";
import { bookingEvent, bookingTransition, pushMessage, pushRecipients } from "../functions/src/push-events";
import { dayText } from "../functions/src/dates";
import { horseAccount } from "../functions/src/accounts";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const fahad: Actor = { uid: "u_fahad", role: "owner", displayName: "فهد", ownerRecordId: "fahad" };
const H = "r33s_horse";
const at = (day: string) => day + "T09:00:00Z";
const result = (fn: () => unknown) => { try { fn(); return "قُبل"; } catch (e) { return (e as Error).message; } };
let n = 0;
const run = (s: State, a: Actor, action: string, data: Record<string, any> = {}, id?: string, now = "2026-12-08T09:00:00Z") =>
  applyCommand(s, a, { action, requestId: `r33s_${++n}`, id, data: action === "booking.create" && !("expectedPolicy" in data)
    ? { ...data, expectedPolicy: bookingPolicy(s.services.find((x) => x.id === data.serviceId)!, Number(data.expectedPrice || 0), "owner").text } : data }, now);
const ride = { kind: "booking", name: "ركوب الخيل", description: "", visitorPrice: 150, ownerPrice: 150, ownerFree: false,
  duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "08:00", to: "20:00", capacity: 3, policy: { freeHours: 12, noShow: "percent", percent: 50 } };
const base = () => {
  const s0 = Object.assign(emptyState(), { owners: [{ id: "fahad", displayName: "فهد" }] }) as State;
  const s = applyCommand(s0, admin, { action: "horse.save", requestId: H, data: { name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-12-01",
    dueDate: "2027-01-01", boardingFee: 0, billingPolicy: "full_month", paymentTiming: "end", feeding: [] } }, at("2026-12-01"));
  return applyCommand(s, admin, { action: "service.save", requestId: "r33s_ride", data: ride }, at("2026-12-01"));
};
const bk = (s: State, id: string) => s.bookings.find((b) => b.id === id)!;
/** حجز مؤكد تنشئه الإدارة لخيل فهد (الصف 177). */
const book = (s: State, date: string, time: string, now = "2026-12-05T09:00:00Z") => {
  const next = run(s, employee, "booking.create", { serviceId: "r33s_ride", horseId: H, date, time, acceptPolicy: true, expectedPrice: 150 }, undefined, now);
  return { s: next, id: next.bookings[next.bookings.length - 1].id as string };
};
/** طلب معلّق: تغيير فهد موعد حجزه المؤكد بنفسه يعيده للمراجعة (الطريق الحي اليوم لطلب مالك معلّق). */
const pending = (s: State, from: string, to: string, time: string) => {
  const b = book(s, from, time);
  const next = run(b.s, fahad, "booking.move", { date: to, time }, b.id, "2026-12-05T10:00:00Z");
  assert.equal(bk(next, b.id).status, "pending");
  return { s: next, id: b.id };
};
const members = [{ id: "u_fahad", role: "owner", ownerRecordId: "fahad", disabled: false, membershipApproved: true }];
const slot = (s: State, date: string, time: string) => Number(s.bookingSlots.find((x) => x.id === `r33s_ride_${date}`)?.counts?.[time] || 0);
const checkout = (s: State) => applyCommand(s, admin, { action: "horse.checkout", id: H, requestId: `r33s_out_${++n}`,
  data: { exitDate: "2026-12-10", exitReason: "customer_request" } }, at("2026-12-10"));

test("حكم يوم الخروج (مراجعة ٥): الإخراج يلغي بلا رسوم كل حجز مؤكد في يوم الخروج أو بعده بلا حضور مسجّل، ولو بدأ موعده؛ وما قبله وما سُجّل حضوره كما هو", () => {
  let s = base();
  const before = book(s, "2026-12-09", "17:00"); s = before.s;               // قبل يوم الخروج، مؤكد بلا حضور: لا يُمس
  const attended = book(s, "2026-12-09", "10:00"); s = attended.s;
  s = run(s, employee, "booking.attendance", { attended: true }, attended.id, "2026-12-09T08:00:00Z");
  const noShowSameDay = book(s, "2026-12-10", "08:00"); s = noShowSameDay.s; // يوم الخروج، سُجّل «لم يحضر»: لا يُمس
  s = run(s, employee, "booking.attendance", { attended: false }, noShowSameDay.id, "2026-12-10T05:30:00Z");
  const startedSameDay = book(s, "2026-12-10", "10:00"); s = startedSameDay.s; // يوم الخروج، بدأ قبل الإخراج (07:00Z) ولا حضور
  const sameDay = book(s, "2026-12-10", "17:00"); s = sameDay.s;             // يوم الخروج، بعد ساعة الإخراج
  const later = book(s, "2026-12-15", "17:00"); s = later.s;
  const feeBefore = horseAccount(s, s.horses.find((h) => h.id === H)!, "2026-12-10", "2027-01-31").items.reduce((k, i) => k + i.amount, 0);
  const out = checkout(s);
  assert.deepEqual([before, attended, noShowSameDay, startedSameDay, sameDay, later].map((x) => bk(out, x.id).status),
    ["confirmed", "attended", "no_show", "cancelled", "cancelled", "cancelled"]);
  for (const x of [startedSameDay, sameDay, later]) {
    const b = bk(out, x.id);
    assert.deepEqual([b.horseLeft, b.cancelledByStaff, Number(b.fee || 0), Number(b.charged || 0)], [true, true, 0, 0]);
    // الإشعار نفسه (N-08) لصاحب الحجز.
    const event = bookingEvent(bookingTransition(bk(s, x.id), b)!, "st", x.id, b);
    assert.equal(event.kind, "booking_cancelled");
    assert.deepEqual(pushRecipients(event, members as any), ["u_fahad"]);
  }
  // بلا رسوم: لا بند جديد على كشف الخيل من الإلغاء.
  const feeAfter = horseAccount(out, out.horses.find((h) => h.id === H)!, "2026-12-10", "2027-01-31").items.reduce((k, i) => k + i.amount, 0);
  assert.equal(feeAfter <= feeBefore, true);
  assert.deepEqual([slot(s, "2026-12-10", "17:00"), slot(out, "2026-12-10", "17:00"), slot(out, "2026-12-10", "10:00")], [1, 0, 0]);
  // حجز يوم الخروج بقي مؤكدًا من بيانات قبل الحكم: لا «لم يحضر» برسومه ولا نقل.
  const legacy = { ...out, bookings: out.bookings.map((b) => b.id === sameDay.id ? { ...b, status: "confirmed" } : b) } as State;
  assert.equal(result(() => run(legacy, employee, "booking.attendance", { attended: false }, sameDay.id, "2026-12-10T14:05:00Z")), HORSE_LEFT_BOOKING);
});

test("مراجعة ٦: الطلب المعلّق لخيل خرج، في يوم الخروج أو بعده، يُلغى بلا رسوم ويُبلَّغ صاحبه بإشعار الخروج نفسه؛ والمعلّق قبل يوم الخروج كما هو", () => {
  let s = base();
  const later = pending(s, "2026-12-12", "2026-12-13", "17:00"); s = later.s;
  const sameDay = pending(s, "2026-12-11", "2026-12-10", "18:00"); s = sameDay.s;
  // معلّق قبل يوم الخروج (بيانات قديمة): لا يُمس.
  const old = { ...bk(s, later.id), id: "r33s_old_pending", date: "2026-12-09" };
  s = { ...s, bookings: [...s.bookings, old] } as State;
  const out = checkout(s);
  assert.deepEqual([bk(out, later.id).status, bk(out, sameDay.id).status, bk(out, "r33s_old_pending").status], ["cancelled", "cancelled", "pending"]);
  for (const x of [later, sameDay]) {
    const b = bk(out, x.id);
    assert.deepEqual([b.horseLeft, b.cancelledByStaff, Number(b.fee || 0), Number(b.charged || 0)], [true, true, 0, 0]);
    const event = bookingEvent(bookingTransition(bk(s, x.id), b)!, "st", x.id, b);
    assert.equal(event.kind, "booking_cancelled");
    assert.deepEqual(pushRecipients(event, members as any), ["u_fahad"]);
    assert.match(pushMessage(event, "u_fahad", "t").notification.body, /^خرج «نجمة» من الإسطبل، فأُلغي حجزك \(ركوب الخيل، \d\d\/12\/2026\) بلا رسوم\.$/);
  }
  assert.deepEqual([slot(s, "2026-12-13", "17:00"), slot(out, "2026-12-13", "17:00")], [1, 0]);
  // الخادم يقرأ المعلّقة أيضًا لهذا الخيل (باستعلام المساواة نفسه لكل حالة).
  assert.deepEqual(EXIT_CANCELS_BOOKING, ["confirmed", "pending"]);
  const index = readFileSync("functions/src/index.ts", "utf8");
  const read = index.slice(index.indexOf('c.action === "horse.checkout") {'), index.indexOf('c.action === "horse.checkout") {') + 600);
  assert.match(read, /for \(const status of EXIT_CANCELS_BOOKING\)/);
  assert.match(read, /where\("horseId", "==", c\.id\)\.where\("status", "==", status\)/);
});

test("مراجعة ٧ و١٠: feeWaiver بلا معرّف حساب من ألغى؛ وتاريخ الحجز في إشعاري إلغاء الرسوم والخروج dd/MM/yyyy", () => {
  let s = base();
  const b = book(s, "2026-12-11", "17:00"); s = b.s;
  s = run(s, employee, "booking.attendance", { attended: false }, b.id, "2026-12-11T14:05:00Z");
  const after = run(s, admin, "booking.fee.waive", { reason: "ظرف صحي" }, b.id, "2026-12-11T15:00:00Z");
  const w = bk(after, b.id).feeWaiver;
  assert.equal("by" in w, false);
  assert.equal(JSON.stringify(w).includes(admin.uid), false);
  assert.deepEqual([w.reason, w.byName, w.amount], ["ظرف صحي", "مالك الإسطبل", 75]);
  const event = bookingEvent(bookingTransition(bk(s, b.id), bk(after, b.id))!, "st", b.id, bk(after, b.id));
  assert.equal(event.kind, "fee_waived");
  assert.equal(pushMessage(event, "u_fahad", "t").notification.body, "أُلغيت رسوم عدم الحضور 75.00 ر.س عن حجز ركوب الخيل يوم 11/12/2026. السبب: ظرف صحي");
  assert.equal(pushMessage(event, "u_fahad", "t", 1000, "en").notification.body,
    "The 75.00 SAR no-show fee for your ركوب الخيل booking on 11/12/2026 was waived. Reason: ظرف صحي");
  const later = book(after, "2026-12-15", "17:00");
  const out = checkout(later.s);
  const ev = bookingEvent(bookingTransition(bk(later.s, later.id), bk(out, later.id))!, "st", later.id, bk(out, later.id));
  assert.equal(pushMessage(ev, "u_fahad", "t").notification.body, "خرج «نجمة» من الإسطبل، فأُلغي حجزك (ركوب الخيل، 15/12/2026) بلا رسوم.");
  assert.equal(pushMessage(ev, "u_fahad", "t", 1000, "en").notification.body, "نجمة left the stable, so your booking (ركوب الخيل, 15/12/2026) was canceled with no fee.");
  assert.deepEqual([dayText("2026-01-05"), dayText(""), dayText("غير تاريخ")], ["05/01/2026", "", "غير تاريخ"]);
});

test("مراجعة ١٠: إشعار تغيير الموعد بالعربي «يوم 11/12/2026 الساعة 17:00»، والإنجليزي كما هو، وslot المحفوظ بتاريخه الأصلي", () => {
  let s = base();
  const b = book(s, "2026-12-10", "17:00"); s = b.s;
  const moved = run(s, employee, "booking.move", { date: "2026-12-11", time: "17:00" }, b.id, "2026-12-08T09:00:00Z");
  const kind = bookingTransition(bk(s, b.id), bk(moved, b.id))!;
  const event = bookingEvent(kind, "st", b.id, bk(moved, b.id));
  assert.deepEqual([kind, event.slot], ["booking_moved", "2026-12-11 الساعة 17:00"]);
  assert.equal(pushMessage(event, "u_fahad", "t").notification.body, "موعدك الجديد لحجز ركوب الخيل للخيل «نجمة» يوم 11/12/2026 الساعة 17:00.");
  assert.equal(pushMessage(event, "u_fahad", "t", 1000, "en").notification.body, "Your new appointment for ركوب الخيل for نجمة is Friday, Dec 11 at 5:00 PM.");
  // slot غير متوقع يُعرض كما هو بلا كسر.
  assert.equal(pushMessage({ kind: "booking_moved", stableId: "st", slot: "غدًا" }, "u", "t").notification.body, "موعدك الجديد يوم غدًا.");
});
