// إسطبلي: تطابق الفحوص تسمية مالك الإسطبل في التطبيق.
// إسطبلي: اختبارات إصلاحات الحجوزات (تغيير الموعد، منع التداخل، توقيت الحضور،
// تغيّر السياسة، صيغة الجوال، تعديل جدول الخدمة، والطلب المعلّق القديم). بيانات مصطنعة فقط.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { confirmedBookingQuote } from "../src/booking-quote";
import { visitorBalance, bookingPolicy, hoursUntil, normalizePhone, overlaps, slotDocId, timeLeftText, FREE_VISITOR_TEXT, FREE_OWNER_TEXT } from "../functions/src/services";

const NOW = "2026-11-09T11:00:00Z"; // 14:00 بتوقيت الرياض، الاثنين
const TODAY = "2026-11-09";
const admin: Actor = { uid: "admin", role: "admin", displayName: "المدير" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const owner: Actor = { uid: "owner_user", role: "owner", displayName: "مالك", ownerRecordId: "o1" };
const visitor: Actor = { uid: "visitor_1", role: "visitor", displayName: "سارة" };
const visitor2: Actor = { uid: "visitor_2", role: "visitor", displayName: "خالد" };
let seq = 0;
const rid = () => `istabli_${String(++seq).padStart(5, "0")}`;

function policyFor(s: State, a: Actor, data: Record<string, any>) {
  const svc = s.services.find((x) => x.id === data.serviceId)!;
  const who = a.role === "visitor" || data.who === "visitor" ? "visitor" : "owner";
  return bookingPolicy(svc, Number(data.expectedPrice || 0), who).text;
}
const run = (s: State, a: Actor, action: string, data: Record<string, any> = {}, id?: string, now = NOW, requestId = rid()) =>
  applyCommand(s, a, {
    action, requestId, id,
    data: action === "booking.create" && !("expectedPolicy" in data) ? { ...data, expectedPolicy: policyFor(s, a, data) } : data,
  }, now);

const ride = {
  kind: "booking", name: "ركوب الخيل", description: "", visitorPrice: 150, ownerPrice: 100, ownerFree: false,
  duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "16:00", to: "20:00", capacity: 1,
  policy: { freeHours: 12, noShow: "percent", percent: 50 },
};
const pool = { ...ride, name: "المسبح", from: "16:30", to: "20:30", capacity: 3 };
function fixture(): State {
  let s = emptyState();
  s.owners = [{ id: "o1", displayName: "مالك" }];
  s.horses = [{
    id: "h1", name: "نجمة", ownerId: "o1", ownerName: "مالك", status: "boarding",
    entryDate: "2026-09-01", dueDate: "2026-09-01", paymentTiming: "start", boardingFee: 1500, feeding: [],
  }];
  s = run(s, admin, "service.save", ride, undefined, NOW, "svc_ride");
  s = run(s, admin, "service.save", pool, undefined, NOW, "svc_pool");
  return s;
}
const book = (s: State, a: Actor, data: Record<string, any>, now = NOW) =>
  run(s, a, "booking.create", { serviceId: "svc_ride", date: "2026-11-10", time: "17:00", acceptPolicy: true, expectedPrice: 150, ...data }, undefined, now);
const last = (s: State) => s.bookings[s.bookings.length - 1];
const count = (s: State, svc: string, date: string, time: string) =>
  Number(s.bookingSlots.find((x) => x.id === slotDocId(svc, date))?.counts?.[time] || 0);

test("move: staff moves a confirmed booking; places move with it and the status stays confirmed", () => {
  let s = book(fixture(), visitor, {});
  const b = last(s);
  s = run(s, admin, "booking.review", { decision: "confirm" }, b.id);
  s = run(s, employee, "booking.move", { date: "2026-11-11", time: "18:00" }, b.id);
  const moved = s.bookings.find((x) => x.id === b.id)!;
  assert.equal(moved.date, "2026-11-11");
  assert.equal(moved.time, "18:00");
  assert.equal(moved.status, "confirmed");
  assert.equal(moved.price, 150, "السعر المتفق عليه يبقى");
  assert.equal(count(s, "svc_ride", "2026-11-10", "17:00"), 0);
  assert.equal(count(s, "svc_ride", "2026-11-11", "18:00"), 1);
  assert.match(moved.history.at(-1).movedFrom, /2026-11-10 17:00/);
});

test("move: the booker's own move returns the booking to review; not allowed inside the late window", () => {
  let s = book(fixture(), visitor, {});
  const b = last(s);
  s = run(s, admin, "booking.review", { decision: "confirm" }, b.id);
  s = run(s, visitor, "booking.move", { date: "2026-11-12", time: "16:00" }, b.id);
  assert.equal(s.bookings.find((x) => x.id === b.id)!.status, "pending");
  s = run(s, admin, "booking.review", { decision: "confirm" }, b.id);
  // قبل الموعد بست ساعات (المهلة المجانية ١٢ ساعة): لا يعدّل صاحب الحجز، والموظف يقدر.
  const late = "2026-11-12T07:00:00Z";
  assert.throws(() => run(s, visitor, "booking.move", { date: "2026-11-13", time: "16:00" }, b.id, late), /مهلة التعديل/);
  s = run(s, admin, "booking.move", { date: "2026-11-13", time: "16:00" }, b.id, late);
  assert.equal(s.bookings.find((x) => x.id === b.id)!.date, "2026-11-13");
});

test("move: capacity, other people's bookings, past slots and same slot are refused", () => {
  let s = book(fixture(), visitor, {});
  const mine = last(s);
  s = book(s, visitor2, { time: "18:00" });
  assert.throws(() => run(s, visitor, "booking.move", { date: "2026-11-10", time: "18:00" }, mine.id), /اكتمل/);
  assert.throws(() => run(s, visitor2, "booking.move", { date: "2026-11-11", time: "16:00" }, mine.id), /حجوزاتك فقط/);
  assert.throws(() => run(s, visitor, "booking.move", { date: "2026-11-10", time: "17:00" }, mine.id), /مختلف/);
  assert.throws(() => run(s, visitor, "booking.move", { date: TODAY, time: "13:00" }, mine.id), /غير متاح/);
  assert.throws(() => run(s, visitor, "booking.move", { date: "2026-11-08", time: "16:00" }, mine.id), /خلال/);
  assert.throws(() => run(s, owner, "booking.move", { date: "2026-11-11", time: "16:00" }, mine.id), /حجوزاتك فقط/);
});

test("two people at the same time: a full slot refuses the second; one person cannot overlap two services", () => {
  let s = book(fixture(), visitor, {});
  assert.throws(() => book(s, visitor2, {}), /اكتمل/, "سعة ١: لا يحجز اثنان الموعد نفسه");
  // نفس الزائر: المسبح ١٦:٣٠ يتداخل مع ركوب ١٧:٠٠–١٨:٠٠ (١٦:٣٠–١٧:٣٠).
  assert.throws(() => book(s, visitor, { serviceId: "svc_pool", time: "17:30" }), /يتداخل/);
  assert.throws(() => book(s, visitor, { serviceId: "svc_pool", time: "16:30" }), /يتداخل/);
  s = book(s, visitor, { serviceId: "svc_pool", time: "18:30" }); // بعد انتهاء الركوب: مسموح
  // نفس الخيل لا يُحجز له موعدان متداخلان.
  // إسطبلي (الجولة ٣٢، C-39، الصف 177): حجز خيل المالك تنشئه الإدارة (مالك الخيل لا ينشئ حجزًا). كان: owner.
  s = book(s, employee, { horseId: "h1", time: "19:00", expectedPrice: 100 });
  assert.throws(() => book(s, admin, { horseId: "h1", serviceId: "svc_pool", time: "19:30", expectedPrice: 100 }), /للخيل حجز آخر/);
  // بعد إلغاء الحجز يصير الموعد متاحاً.
  const first = s.bookings.find((x) => x.visitorId === visitor.uid && x.serviceId === "svc_ride")!;
  s = run(s, visitor, "booking.cancel", { expectedFee: 0 }, first.id);
  s = book(s, visitor2, {});
  assert.equal(count(s, "svc_ride", "2026-11-10", "17:00"), 1);
});

test("attendance only after the slot starts (no no-show fee in the morning of the booking day)", () => {
  let s = book(fixture(), visitor, {});
  const b = last(s);
  s = run(s, admin, "booking.review", { decision: "confirm" }, b.id);
  const morning = "2026-11-10T06:00:00Z"; // ٠٩:٠٠ يوم الحجز، والموعد ١٧:٠٠
  assert.throws(() => run(s, admin, "booking.attendance", { attended: false }, b.id, morning), /لم يبدأ/);
  s = run(s, admin, "booking.attendance", { attended: false }, b.id, "2026-11-10T14:05:00Z");
  const done = s.bookings.find((x) => x.id === b.id)!;
  assert.equal(done.status, "no_show");
  assert.equal(done.fee, 75);
});

test("a changed policy needs a new agreement before booking", () => {
  let s = fixture();
  const accepted = policyFor(s, visitor, { serviceId: "svc_ride", expectedPrice: 150 });
  s = run(s, admin, "service.save", { ...ride, policy: { freeHours: 12, noShow: "full", percent: 0 } }, "svc_ride");
  assert.throws(() => book(s, visitor, { expectedPolicy: accepted }), /تغيّرت سياسة الحجز/);
  s = book(s, visitor, {});
  assert.equal(last(s).policy.noShow, "full");
});

test("free visitor booking shows the visitor text, not the horse-owner text", () => {
  let s = fixture();
  s = run(s, admin, "service.save", { ...ride, visitorPrice: 0 }, "svc_ride");
  s = book(s, visitor, { expectedPrice: 0 });
  // إسطبلي: نص الحجز المجاني يبيّن مهلة تعديل الموعد أيضًا.
  const deadline = " يمكنك تعديل الحجز المؤكد إذا بقي على الموعد 12 ساعة أو أكثر.";
  assert.equal(last(s).policy.text, FREE_VISITOR_TEXT + deadline);
  s = run(s, admin, "service.save", { ...pool, ownerFree: true }, "svc_pool");
  // إسطبلي (الجولة ٣٢، C-39، الصف 177): الإدارة تحجز لخيل المالك، والنص نص مالك الخيل نفسه. كان: owner.
  s = book(s, employee, { horseId: "h1", serviceId: "svc_pool", time: "18:30", expectedPrice: 0 });
  assert.equal(last(s).policy.text, FREE_OWNER_TEXT + deadline);
});

test("one visitor account for the same Saudi number in any format", () => {
  for (const raw of ["0551234567", "+966551234567", "00966551234567", "966 55 123 4567", "551234567"])
    assert.equal(normalizePhone(raw), "966551234567", raw);
  let s = book(fixture(), admin, { who: "visitor", visitorName: "زائر", visitorPhone: "0551234567" });
  s = book(s, admin, { who: "visitor", visitorName: "زائر", visitorPhone: "+966551234567", time: "18:00" });
  assert.equal(s.visitorAccounts.length, 1);
  assert.equal(s.bookings[0].visitorId, s.bookings[1].visitorId);
});

test("editing a booking service cannot strand existing bookings (days, hours or duration)", () => {
  let s = book(fixture(), visitor, {}); // الثلاثاء ٢٠٢٦-١١-١٠ ١٧:٠٠
  assert.throws(() => run(s, admin, "service.save", { ...ride, days: [0, 1, 3, 4, 5, 6] }, "svc_ride"), /لا يناسب الجدول/);
  assert.throws(() => run(s, admin, "service.save", { ...ride, from: "16:30", to: "20:30" }, "svc_ride"), /لا يناسب الجدول/);
  assert.throws(() => run(s, admin, "service.save", { ...ride, duration: 30 }, "svc_ride"), /لا يناسب الجدول/);
  s = run(s, admin, "service.save", { ...ride, visitorPrice: 175, capacity: 2 }, "svc_ride"); // السعر والسعة مسموحان
  assert.equal(last(s).price, 150, "الحجز القائم يحتفظ بسعره");
  // بعد تغيير موعد الحجز إلى يوم يبقى في الجدول، يصير حذف الثلاثاء ممكناً.
  s = run(s, admin, "booking.move", { date: "2026-11-11", time: "17:00" }, last(s).id);
  s = run(s, admin, "service.save", { ...ride, visitorPrice: 175, capacity: 2, days: [0, 1, 3, 4, 5, 6] }, "svc_ride");
  assert.deepEqual(s.services.find((x) => x.id === "svc_ride")!.days, [0, 1, 3, 4, 5, 6]);
});

test("an old pending request can still be rejected after its day counter left the read window", () => {
  let s = book(fixture(), visitor, {});
  const b = last(s);
  s.bookingSlots = []; // كما يقرأ الخادم بعد خروج يوم الحجز من نافذة العدادات
  s = run(s, admin, "booking.review", { decision: "reject", reason: "قديم" }, b.id, "2026-11-14T10:00:00Z");
  assert.equal(s.bookings.find((x) => x.id === b.id)!.status, "rejected");
});

test("overlap helper follows each booking's own duration", () => {
  const a = { date: TODAY, time: "16:00", duration: 60 };
  assert.equal(overlaps(a, { date: TODAY, time: "16:30", duration: 30 }), true);
  assert.equal(overlaps(a, { date: TODAY, time: "17:00", duration: 60 }), false);
  assert.equal(overlaps(a, { date: "2026-11-10", time: "16:00", duration: 60 }), false);
});

test("late-cancellation warning shows minutes under an hour and never rounds up to the free window", () => {
  // ٢٥ دقيقة قبل موعد ١٤:٢٥ (الآن ١٤:٠٠ بتوقيت الرياض): كانت تظهر «0 ساعة».
  assert.equal(timeLeftText(hoursUntil({ date: TODAY, time: "14:25" }, NOW)), "25 دقيقة");
  assert.equal(timeLeftText(0.001), "دقيقة واحدة");
  assert.equal(timeLeftText(hoursUntil({ date: TODAY, time: "15:00" }, NOW)), "ساعة واحدة");
  // ١١.٦ ساعة مع مهلة إلغاء مجاني ١٢ ساعة: «11 ساعة» لا «12 ساعة».
  assert.equal(timeLeftText(11.6), "11 ساعة");
});

test("move: a visitor with unpaid fees cannot move their own booking; staff still can", () => {
  let s = book(fixture(), visitor, {});
  const b = last(s);
  s = run(s, admin, "booking.review", { decision: "confirm" }, b.id);
  // رسوم إلغاء متأخر غير مسددة على نفس الزائر من حجز آخر
  s = book(s, visitor, { time: "19:00", date: "2026-11-09" });
  const late = last(s);
  s = run(s, admin, "booking.review", { decision: "confirm" }, late.id);
  s = run(s, visitor, "booking.cancel", { expectedFee: 75 }, late.id, "2026-11-09T14:30:00Z");
  assert.throws(() => run(s, visitor, "booking.move", { date: "2026-11-11", time: "16:00" }, b.id, "2026-11-09T14:31:00Z"), /بعد سدادها/);
  s = run(s, employee, "booking.move", { date: "2026-11-11", time: "16:00" }, b.id, "2026-11-09T14:31:00Z");
  assert.equal(s.bookings.find((x) => x.id === b.id)!.date, "2026-11-11");
});

// إسطبلي (قرار أمجد 2026-11-27): إيقاف خدمة حجز يلغي حجوزاتها القائمة القادمة ويُعيد أماكنها، بتأكيد صريح.
test("stopping a booking service cancels its upcoming open bookings, frees their places, and needs explicit confirmation", () => {
  let s = book(fixture(), visitor, {});
  const pending = last(s);
  s = book(s, visitor2, { time: "18:00" });
  const confirmed = last(s);
  s = run(s, admin, "booking.review", { decision: "confirm" }, confirmed.id);
  s = book(s, visitor2, { serviceId: "svc_pool", date: "2026-11-11", time: "17:30" });
  const otherService = last(s);
  assert.throws(() => run(s, admin, "service.save", { ...ride, active: false }, "svc_ride"), /حجزين قائمين.*أكّد الإيقاف/);
  // إسطبلي: التأكيد يخص الحجوزات التي راجعها المدير.
  s = stop(s, [pending.id, confirmed.id]);
  for (const id of [pending.id, confirmed.id]) {
    const b = s.bookings.find((x) => x.id === id)!;
    assert.equal(b.status, "cancelled");
    assert.equal(b.cancelledByStaff, true);
    assert.equal(b.serviceStopped, true);
    assert.equal(b.cancelReason, "أوقف الإسطبل هذه الخدمة");
    assert.ok(!(b.fee > 0) && !(b.charged > 0), "إلغاء الإسطبل بلا رسوم");
  }
  assert.equal(count(s, "svc_ride", "2026-11-10", "17:00"), 0);
  assert.equal(count(s, "svc_ride", "2026-11-10", "18:00"), 0);
  assert.equal(s.bookings.find((x) => x.id === otherService.id)!.status, "pending", "حجوزات خدمة أخرى لا تتأثر");
  assert.throws(() => book(s, visitor, { time: "19:00" }), /الخدمة غير متاحة للحجز/);
});

test("stopping a booking service with no upcoming bookings needs no confirmation; past bookings stay as they are", () => {
  let s = book(fixture(), visitor, {});
  const b = last(s);
  s = run(s, admin, "booking.review", { decision: "confirm" }, b.id);
  const after = "2026-11-10T15:30:00Z"; // بعد بداية الموعد
  s = run(s, admin, "service.save", { ...ride, active: false }, "svc_ride", after);
  assert.equal(s.bookings.find((x) => x.id === b.id)!.status, "confirmed", "الموعد بدأ: تُسجّل الإدارة الحضور أو عدمه");
  assert.equal(s.services.find((x) => x.id === "svc_ride")!.active, false);
});

const stop = (s: State, ids: string[], now = NOW, requestId = rid()) =>
  run(s, admin, "service.save", { ...ride, active: false, confirmCancelBookings: true, expectedBookingIds: ids }, "svc_ride", now, requestId);

test("stop requires the bookings the manager reviewed, even after a same-count replacement", () => {
  let s = book(fixture(), visitor, {});
  const first = last(s);
  s = book(s, visitor2, { time: "18:00" });
  const second = last(s);
  assert.throws(() => stop(s, [first.id]), /راجع الحجوزات/);
  s = run(s, visitor, "booking.cancel", { expectedFee: 0 }, first.id);
  assert.throws(() => stop(s, [first.id]), /راجع الحجوزات/);
  assert.throws(() => run(s, admin, "service.save", { ...ride, active: false, confirmCancelBookings: true }, "svc_ride"), /راجع الحجوزات/);
  const stopped = stop(s, [second.id]);
  assert.equal(last(stopped).status, "cancelled");
  assert.throws(() => book(stopped, visitor, {}), /الخدمة غير متاحة/);
});

test("stop at the exact start preserves attendance, horse ledger and slot; retry is idempotent", () => {
  // إسطبلي (الجولة ٣٢، C-39، الصف 177): حجزا الخيل تنشئهما الإدارة مؤكدين مباشرة. كان: يطلبهما المالك ثم يُؤكَّدان.
  let s = book(fixture(), employee, { horseId: "h1", expectedPrice: 100 });
  const started = last(s);
  s = book(s, employee, { horseId: "h1", time: "18:00", expectedPrice: 100 });
  const future = last(s);
  const atStart = "2026-11-10T14:00:00Z";
  assert.throws(() => stop(s, [started.id, future.id], atStart), /راجع الحجوزات/);
  const result = stop(s, [future.id], atStart, "stop_retry");
  assert.equal(result.bookings.find(b => b.id === started.id)?.status, "confirmed");
  assert.equal(last(result).status, "cancelled");
  assert.deepEqual(result.horses, s.horses);
  assert.deepEqual(result.income, s.income);
  assert.equal(count(result, "svc_ride", "2026-11-10", "17:00"), 1);
  assert.equal(count(result, "svc_ride", "2026-11-10", "18:00"), 0);
  assert.deepEqual(stop(result, [future.id], atStart, "stop_retry"), result);
  const attended = run(result, admin, "booking.attendance", { attended: true }, started.id, atStart);
  assert.equal(attended.horses[0].serviceCharges.length, 1);
  assert.equal(attended.horses[0].serviceCharges[0].amount, 100);
});

test("a live price refresh invalidates the checked quote before the client can submit", () => {
  const s = fixture();
  const accepted = { expectedPrice: 150, expectedPolicy: policyFor(s, visitor, { serviceId: "svc_ride", expectedPrice: 150 }) };
  const changed = run(s, admin, "service.save", { ...ride, visitorPrice: 175 }, "svc_ride");
  const current = { expectedPrice: 175, expectedPolicy: policyFor(changed, visitor, { serviceId: "svc_ride", expectedPrice: 175 }) };
  assert.equal(accepted.expectedPolicy, current.expectedPolicy);
  assert.equal(confirmedBookingQuote(accepted, current), null);
  assert.throws(() => book(changed, visitor, accepted), /تغيّر سعر الخدمة/);
  const acceptedAgain = confirmedBookingQuote(current, current);
  assert.ok(acceptedAgain);
  assert.equal(last(book(changed, visitor, acceptedAgain)).price, 175);
});

test("a changed free booking move deadline requires fresh consent, including at its exact boundary", () => {
  let s = run(fixture(), admin, "service.save", { ...ride, visitorPrice: 0 }, "svc_ride");
  const accepted = policyFor(s, visitor, { serviceId: "svc_ride", expectedPrice: 0 });
  s = run(s, admin, "service.save", { ...ride, visitorPrice: 0, policy: { ...ride.policy, freeHours: 24 } }, "svc_ride");
  assert.throws(() => book(s, visitor, { expectedPrice: 0, expectedPolicy: accepted }), /تغيّرت سياسة الحجز/);
  s = book(s, visitor, { expectedPrice: 0 });
  const b = last(s);
  assert.match(b.policy.text, /24 ساعة/);
  s = run(s, admin, "booking.review", { decision: "confirm" }, b.id);
  const move = { date: "2026-11-11", time: "17:00" };
  assert.equal(last(run(s, visitor, "booking.move", move, b.id, "2026-11-09T14:00:00Z")).date, move.date);
  assert.throws(() => run(s, visitor, "booking.move", move, b.id, "2026-11-09T14:00:00.001Z"), /مهلة التعديل/);
  const cancelled = run(s, visitor, "booking.cancel", { expectedFee: 0 }, b.id, "2026-11-09T14:00:00.001Z");
  assert.equal(visitorBalance(cancelled.visitorAccounts[0]).balance, 0);
});

test("voiding a visitor fee receipt restores the exact debt and booking block once", () => {
  let s = book(fixture(), visitor, {});
  const b = last(s);
  s = run(s, admin, "booking.review", { decision: "confirm" }, b.id);
  const now = "2026-11-10T14:00:00Z";
  s = run(s, employee, "booking.attendance", { attended: false }, b.id, now);
  const account = (state: State) => visitorBalance(state.visitorAccounts.find(x => x.id === visitor.uid));
  assert.equal(account(s).unpaidFees, 75);
  s = run(s, employee, "visitor.payment", { amount: 75, method: "cash" }, visitor.uid, now, "fee_receipt");
  assert.equal(account(s).blocked, false);
  const data = { paymentId: "fee_receipt", reason: "تصحيح تسجيل تجريبي" };
  assert.throws(() => run(s, employee, "visitor.payment.void", data, visitor.uid, now), /لمالك الإسطبل فقط/);
  const voided = run(s, admin, "visitor.payment.void", data, visitor.uid, now, "void_receipt");
  assert.deepEqual([account(voided).unpaidFees, account(voided).paid, account(voided).balance], [75, 0, 75]);
  assert.equal(account(voided).blocked, true);
  assert.throws(() => book(voided, visitor, { date: "2026-11-11" }, now), /بعد سدادها/);
  assert.deepEqual(run(voided, admin, "visitor.payment.void", data, visitor.uid, now, "void_receipt"), voided);
  assert.throws(() => run(voided, admin, "visitor.payment.void", data, visitor.uid, now), /ملغاة/);
});

test("retry of a committed stop after reopening leaves a newer reservation intact", () => {
  let s = book(fixture(), visitor, {});
  const reviewed = [last(s).id];
  s = stop(s, reviewed, NOW, "original_stop");
  s = run(s, admin, "service.save", { ...ride, active: true }, "svc_ride");
  s = book(s, visitor2, {});
  const retried = stop(s, reviewed, NOW, "original_stop");
  assert.deepEqual(retried, s);
  assert.equal(last(retried).status, "pending");
  assert.equal(count(retried, "svc_ride", "2026-11-10", "17:00"), 1);
});
