// إسطبلي (الجولة ٣٢، المسار S1: الخادم): أحكام الجولة ٣٢ على أوامر الخادم ورسائله. مراجع الصفوف في dl/approved-decisions.md
// إسطبلي (D-021، ٢١ ديسمبر): تغيير مالك خيل عليه مبلغ أو حجز صار يطلب اختيار مالك الإسطبل؛ الاختبار يرسل «move» (المبلغ ينتقل)، وهو السلوك اللي يتأكد منه.
// وتقرير التصميم (C-01 وC-13 وC-39 وN-04 وN-07..N-11 وA-18 وB-05 وD-06 وB-18).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { assertActionAllowed, emptyState, employeeChangesDue, visibleState, type Actor, type State } from "../functions/src/domain";
import { applyNow as applyCommand } from "./ownership";
import { horseAccount } from "../functions/src/accounts";
import { bookingPolicy, serviceRevenue, visitorBalance } from "../functions/src/services";
import { noShowFeeWaiveProblem, FEE_WAIVE_PAID, FEE_WAIVE_DONE, FEE_WAIVE_NONE, HORSE_LEFT_BOOKING } from "../functions/src/service-commands";
import { bookingEvent, bookingTransition, pushMessage, pushRecipients } from "../functions/src/push-events";
import { describeServerMessage, renderServerMessage, serverMessage, serverMessages } from "../functions/src/server-messages";
import { membershipIndex } from "../functions/src/stables";
import { needs } from "../functions/src/operate-needs";
import { financialActions } from "../functions/src/periods";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const deputy: Actor = { uid: "deputy", role: "admin", displayName: "نائب" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const fahad: Actor = { uid: "u_fahad", role: "owner", displayName: "فهد", ownerRecordId: "fahad" };
const fahadAgent: Actor = { uid: "u_agent", role: "viewer", displayName: "وكيل", ownerRecordId: "fahad" };
const saad: Actor = { uid: "u_saad", role: "owner", displayName: "سعد", ownerRecordId: "saad" };
const guest: Actor = { uid: "u_guest", role: "visitor", displayName: "ضيف" };
const H = "r32s_horse";
const at = (day: string) => day + "T09:00:00Z";
const result = (fn: () => unknown) => { try { fn(); return "قُبل"; } catch (e) { return (e as Error).message; } };
let n = 0;
const run = (s: State, a: Actor, action: string, data: Record<string, any> = {}, id?: string, now = "2026-12-10T09:00:00Z") =>
  applyCommand(s, a, { action, requestId: `r32s_${++n}`, id, data: action === "booking.create" && !("expectedPolicy" in data)
    ? { ...data, expectedPolicy: bookingPolicy(s.services.find((x) => x.id === data.serviceId)!, Number(data.expectedPrice || 0), a.role === "visitor" ? "visitor" : "owner").text } : data }, now);
const ride = { kind: "booking", name: "ركوب الخيل", description: "", visitorPrice: 150, ownerPrice: 150, ownerFree: false,
  duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "16:00", to: "20:00", capacity: 3, policy: { freeHours: 12, noShow: "percent", percent: 50 } };
const horseData = (data: Record<string, unknown> = {}) => ({ name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-12-01",
  dueDate: "2027-01-01", boardingFee: 0, billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...data });
const base = () => {
  const s0 = Object.assign(emptyState(), { owners: [{ id: "fahad", displayName: "فهد" }, { id: "saad", displayName: "سعد" }] }) as State;
  const s = applyCommand(s0, admin, { action: "horse.save", requestId: H, data: horseData() }, at("2026-12-01"));
  return applyCommand(s, admin, { action: "service.save", requestId: "r32s_ride", data: ride }, at("2026-12-01"));
};
const last = (s: State) => s.bookings[s.bookings.length - 1].id as string;
const bk = (s: State, id: string) => s.bookings.find((b) => b.id === id)!;
const horse = (s: State) => s.horses.find((h) => h.id === H)!;
const claim = (s: State, owner: string, day: string) => Math.round(s.horses.filter((h) => h.ownerId === owner)
  .reduce((m, h) => m + horseAccount(s, h, day, "2027-02-28").items.reduce((k, i) => k + i.remaining, 0), 0) * 100) / 100;
/** حجز مؤكد لخيل فهد تنشئه الإدارة (الصف 177: مالك الخيل لا ينشئ حجزًا). */
const horseBooking = (s: State, date: string, now = "2026-12-10T09:00:00Z") => {
  const next = run(s, employee, "booking.create", { serviceId: "r32s_ride", horseId: H, date, time: "17:00", acceptPolicy: true, expectedPrice: 150 }, undefined, now);
  return { s: next, id: last(next) };
};
const visit = (s: State, date: string, now = "2026-12-10T09:00:00Z") => {
  let next = run(s, guest, "booking.create", { serviceId: "r32s_ride", date, time: "17:00", acceptPolicy: true, expectedPrice: 150 }, undefined, now);
  const id = last(next);
  next = run(next, admin, "booking.review", { decision: "confirm" }, id, now);
  return { s: next, id };
};
const members = [
  { id: "u_fahad", role: "owner", ownerRecordId: "fahad", disabled: false, membershipApproved: true },
  { id: "u_saad", role: "owner", ownerRecordId: "saad", disabled: false, membershipApproved: true },
  { id: "u_guest", role: "visitor", disabled: false, membershipApproved: true },
  { id: "emp", role: "employee", disabled: false, membershipApproved: true },
];

/* ---------------- C-01: «إلغاء رسوم عدم الحضور» ---------------- */

test("C-01 زائر: مالك الإسطبل أو نائبه أو الموظف (D-128، P-031) يلغي رسوم عدم الحضور بسبب إلزامي، فيُرفع منع الحجز ويُحفظ السبب ومن ومتى، ويُبلَّغ الزائر", () => {
  let { s, id } = visit(base(), "2026-12-11");
  s = run(s, employee, "booking.attendance", { attended: false }, id, "2026-12-11T14:05:00Z");
  const before = visitorBalance(s.visitorAccounts.find((x) => x.visitorId === "u_guest"));
  assert.deepEqual([before.unpaidFees, before.blocked, noShowFeeWaiveProblem(s, bk(s, id), "2026-12-12")], [75, true, ""]);
  // مالك الخيل والزائر يُرفضان قبل أي قراءة (والموظف كان يُرفض قبل D-128)؛ والسبب إلزامي.
  for (const who of [fahad, fahadAgent, guest])
    assert.equal(result(() => run(s, who, "booking.fee.waive", { reason: "عذر" }, id, "2026-12-12T09:00:00Z")), "إلغاء رسوم عدم الحضور لإدارة الإسطبل والموظف فقط");
  assert.throws(() => assertActionAllowed(guest, "booking.fee.waive"), /لإدارة الإسطبل والموظف فقط/);
  assert.equal(result(() => run(s, employee, "booking.fee.waive", { reason: "" }, id, "2026-12-12T09:00:00Z")), "أكمل سبب الإلغاء");
  assert.equal(bk(run(s, employee, "booking.fee.waive", { reason: "عذر" }, id, "2026-12-12T09:00:00Z"), id).feeWaiver.byName, employee.displayName);
  assert.equal(result(() => run(s, admin, "booking.fee.waive", { reason: "  " }, id, "2026-12-12T09:00:00Z")), "أكمل سبب الإلغاء");
  const after = run(s, deputy, "booking.fee.waive", { reason: "ظرف صحي" }, id, "2026-12-12T09:00:00Z");
  const b = bk(after, id), balance = visitorBalance(after.visitorAccounts.find((x) => x.visitorId === "u_guest"));
  assert.deepEqual([balance.unpaidFees, balance.blocked, balance.balance], [0, false, 0]);
  // إسطبلي (الجولة ٣٣، مراجعة ٧): feeWaiver بلا معرّف حساب من ألغى (الوثيقة يقرؤها صاحب الحجز)؛ الاسم بدله. كان by: "deputy".
  assert.deepEqual([b.status, b.fee, b.charged, b.feeWaiver.reason, b.feeWaiver.by, b.feeWaiver.byName, b.feeWaiver.amount, b.feeWaiver.at],
    ["no_show", 75, 0, "ظرف صحي", undefined, "نائب", 75, "2026-12-12T09:00:00Z"]);
  const line = after.visitorAccounts.find((x) => x.visitorId === "u_guest")!.charges.find((c: any) => c.id === `no_show_${id}`);
  assert.deepEqual([line.void, line.voidReason, line.voidedBy], [true, "ظرف صحي", "deputy"]);
  // مرة واحدة فقط، ويحجز الزائر بعدها.
  assert.equal(result(() => run(after, admin, "booking.fee.waive", { reason: "مرة ثانية" }, id, "2026-12-12T10:00:00Z")), FEE_WAIVE_DONE);
  assert.equal(result(() => visit(after, "2026-12-14", "2026-12-12T11:00:00Z")), "قُبل");
  // الإشعار للزائر بسببه (الصف 8).
  const kind = bookingTransition(bk(s, id), b);
  assert.equal(kind, "fee_waived");
  const event = bookingEvent(kind!, "st", id, b);
  assert.deepEqual(pushRecipients(event, members as any), ["u_guest"]);
  assert.equal(pushMessage(event, "u_guest", "t").notification.title, "ألغى الإسطبل رسوم عدم الحضور");
  // إسطبلي (الجولة ٣٣، مراجعة ١٠): التاريخ 11/12/2026 كما في التطبيق؛ كان 2026-12-11 الخام.
  assert.equal(pushMessage(event, "u_guest", "t").notification.body, "أُلغيت رسوم عدم الحضور 75.00 ر.س عن حجز ركوب الخيل يوم 11/12/2026. السبب: ظرف صحي");
  assert.equal(pushMessage(event, "u_guest", "t", 1000, "en").notification.body,
    "The 75.00 SAR no-show fee for your ركوب الخيل booking on 11/12/2026 was waived. Reason: ظرف صحي");
});

test("C-01: لا إلغاء لرسوم عليها دفعة مسجلة، ولا لحجز بلا رسوم عدم حضور", () => {
  let { s, id } = visit(base(), "2026-12-11");
  s = run(s, employee, "booking.attendance", { attended: false }, id, "2026-12-11T14:05:00Z");
  const acc = s.visitorAccounts.find((x) => x.visitorId === "u_guest")!;
  const paid = run(s, admin, "visitor.payment", { amount: 10, method: "cash", paidAt: "2026-12-12" }, acc.id, "2026-12-12T09:00:00Z");
  assert.equal(noShowFeeWaiveProblem(paid, bk(paid, id), "2026-12-12"), FEE_WAIVE_PAID);
  assert.equal(result(() => run(paid, admin, "booking.fee.waive", { reason: "عذر" }, id, "2026-12-12T10:00:00Z")), FEE_WAIVE_PAID);
  const attended = visit(base(), "2026-12-11");
  const done = run(attended.s, employee, "booking.attendance", { attended: true }, attended.id, "2026-12-11T14:05:00Z");
  // D-139، P-085: الأمر نفسه على حجز «حضر» يلغي الحضور ويرجعه مؤكدًا.
  assert.equal(bk(run(done, admin, "booking.fee.waive", { reason: "عذر", undo: true }, attended.id, "2026-12-12T10:00:00Z"), attended.id).status, "confirmed");
});

test("C-01 مالك الخيل في شهر مفتوح: البند يُلغى من كشف الحساب وإيراد شهره، ويُبلَّغ المالك ووكيله", () => {
  let { s, id } = horseBooking(base(), "2026-12-11");
  s = run(s, employee, "booking.attendance", { attended: false }, id, "2026-12-11T14:05:00Z");
  assert.deepEqual([claim(s, "fahad", "2026-12-12"), serviceRevenue(horse(s), "2026-12")], [75, 75]);
  const after = run(s, admin, "booking.fee.waive", { reason: "خطأ في التسجيل" }, id, "2026-12-12T09:00:00Z");
  const fee = horse(after).serviceCharges.find((c: any) => c.id === `booking_no_show_${id}`);
  assert.deepEqual([fee.cancelled, fee.cancelReason, fee.reversalDate, fee.feeWaived], [true, "خطأ في التسجيل", undefined, true]);
  assert.deepEqual([claim(after, "fahad", "2026-12-12"), serviceRevenue(horse(after), "2026-12"), bk(after, id).charged], [0, 0, 0]);
  const event = bookingEvent("fee_waived", "st", id, bk(after, id));
  assert.deepEqual(pushRecipients(event, [...members, { id: "u_agent", role: "viewer", ownerRecordId: "fahad", disabled: false, membershipApproved: true }] as any), ["u_fahad", "u_agent"]);
});

test("C-01 مالك الخيل وشهر الرسوم مقفل: تقرير الشهر المقفل كما هو، والعكس في الشهر المفتوح الحالي", () => {
  let { s, id } = horseBooking(base(), "2026-12-11");
  s = run(s, employee, "booking.attendance", { attended: false }, id, "2026-12-11T14:05:00Z");
  // أمر مالي في يناير يقفل ديسمبر ويحفظ تقريره.
  s = run(s, admin, "expense.save", { name: "صيانة", cost: 10, frequency: "once", allocationScope: "all_active", expenseKind: "operating", chargedTo: "stable", incurredAt: "2027-01-05" }, undefined, "2027-01-05T09:00:00Z");
  const december = s.financialPeriods.find((p) => p.id === "2026-12");
  assert.equal(december?.closed, true);
  const saved = JSON.stringify(december);
  const after = run(s, admin, "booking.fee.waive", { reason: "قرار الإدارة" }, id, "2027-01-06T09:00:00Z");
  const fee = horse(after).serviceCharges.find((c: any) => c.id === `booking_no_show_${id}`);
  assert.deepEqual([fee.cancelled, fee.reversalDate], [true, "2027-01-06"]);
  assert.equal(JSON.stringify(after.financialPeriods.find((p) => p.id === "2026-12")), saved, "التقرير المقفل لا يتغير");
  // ديسمبر يبقى 75 (كما حُفظ)، ويناير يحمل العكس 75؛ والكشف لا يطالب بها.
  // إسطبلي (D-134): العكس داخل إيراد الخدمات نفسه بالسالب؛ كانت له دالة مستقلة (chargeReversals).
  assert.deepEqual([serviceRevenue(horse(after), "2026-12"), serviceRevenue(horse(after), "2027-01")], [75, -75]);
  assert.equal(claim(after, "fahad", "2027-01-06"), 0);
});

test("C-01 التسجيل: أمر مالي في قائمة operate بلا إنشاء وثيقة", () => {
  assert.deepEqual(["bookings", "visitorAccounts", "horses", "financialPeriods"].every((x) => needs["booking.fee.waive"].includes(x as any)), true);
  assert.equal(financialActions.has("booking.fee.waive"), true);
});

/* ---------------- C-13: سبب الرفض في الإشعار ---------------- */

test("C-13: سبب رفض طلب الحجز يُحفظ ويصل في نص الإشعار، وبلا سبب يبقى النص الثابت", () => {
  let s = run(base(), guest, "booking.create", { serviceId: "r32s_ride", date: "2026-12-12", time: "17:00", acceptPolicy: true, expectedPrice: 150 });
  const id = last(s);
  const before = bk(s, id);
  s = run(s, admin, "booking.review", { decision: "reject", reason: "الموعد محجوز لفعالية" }, id);
  const b = bk(s, id);
  assert.equal(b.rejectReason, "الموعد محجوز لفعالية");
  const event = bookingEvent(bookingTransition(before, b)!, "st", id, b);
  assert.equal(pushMessage(event, "u_guest", "t").notification.body, "تعذّر قبول طلب حجز ركوب الخيل يوم 12/12/2026 الساعة 17:00. السبب: الموعد محجوز لفعالية");
  assert.equal(pushMessage(event, "u_guest", "t", 1000, "en").notification.body, "Your request was declined: ركوب الخيل on 12/12/2026 at 17:00. Reason: الموعد محجوز لفعالية");
  const plain = bookingEvent("booking_rejected", "st", id, { ...b, rejectReason: "" });
  assert.equal(pushMessage(plain, "u_guest", "t").notification.body, "تعذّر قبول طلب حجز ركوب الخيل يوم 12/12/2026 الساعة 17:00.");
});

/* ---------------- C-39: مالك الخيل ووكيله لا ينشئان حجزًا ---------------- */

test("C-39 (الصف 177): مالك الخيل ووكيله يُرفض لهما إنشاء الحجز قبل أي قراءة، والإدارة والزائر كما هما", () => {
  const msg = "ينسّق مالك الخيل مواعيده مع الإسطبل عبر واتساب.";
  for (const who of [fahad, fahadAgent]) {
    assert.throws(() => assertActionAllowed(who, "booking.create"), new RegExp(msg));
    assert.equal(result(() => run(base(), who, "booking.create", { serviceId: "r32s_ride", horseId: H, date: "2026-12-12", time: "17:00", acceptPolicy: true, expectedPrice: 150 })), msg);
  }
  assert.equal(serverMessage("ownerBookingViaWhatsapp", "en"), "Horse owners arrange appointments with the stable on WhatsApp.");
  assert.equal(result(() => horseBooking(base(), "2026-12-12")), "قُبل");
  assert.equal(result(() => visit(base(), "2026-12-12")), "قُبل");
  // حجوزاته السابقة تبقى بإلغائها كما هو.
  const { s, id } = horseBooking(base(), "2026-12-14");
  assert.equal(visibleState(s, fahad).bookings.some((b) => b.id === id), true);
  assert.equal(bk(run(s, fahad, "booking.cancel", { expectedFee: 0 }, id), id).status, "cancelled");
});

/* ---------------- N-08: إخراج الخيل يلغي حجوزاته بعد الخروج ---------------- */

test("N-08 (الصف 4): الإخراج يلغي المؤكد بعد تاريخ الخروج بلا رسوم ويُبلَّغ صاحبه؛ ويوم الخروج أيضًا (الجولة ٣٣)، وما حضره كما هو", () => {
  let s = base();
  const early = horseBooking(s, "2026-12-09", "2026-12-08T09:00:00Z"); s = early.s;
  s = run(s, employee, "booking.attendance", { attended: true }, early.id, "2026-12-09T14:05:00Z");
  const same = horseBooking(s, "2026-12-10", "2026-12-09T15:00:00Z"); s = same.s;
  const later = horseBooking(s, "2026-12-15", "2026-12-09T15:00:00Z"); s = later.s;
  const slotBefore = s.bookingSlots.find((x) => x.id === `r32s_ride_2026-12-15`)?.counts?.["17:00"];
  const out = applyCommand(s, admin, { action: "horse.checkout", id: H, requestId: "r32s_out", data: { exitDate: "2026-12-10", exitReason: "customer_request" } }, at("2026-12-10"));
  // إسطبلي (الجولة ٣٣، حكم المدير ليوم الخروج ومراجعة ٥): حجز يوم الخروج المؤكد بلا حضور يُلغى كذلك؛ كان «confirmed».
  assert.deepEqual([bk(out, early.id).status, bk(out, same.id).status, bk(out, later.id).status], ["attended", "cancelled", "cancelled"]);
  const b = bk(out, later.id);
  assert.deepEqual([b.horseLeft, b.cancelledByStaff, Number(b.fee || 0), Number(b.charged || 0)], [true, true, 0, 0]);
  assert.deepEqual([slotBefore, out.bookingSlots.find((x) => x.id === `r32s_ride_2026-12-15`)?.counts?.["17:00"]], [1, 0]);
  const event = bookingEvent(bookingTransition(bk(s, later.id), b)!, "st", later.id, b);
  assert.equal(event.kind, "booking_cancelled");
  assert.deepEqual(pushRecipients(event, members as any), ["u_fahad"]);
  // إسطبلي (الجولة ٣٣، مراجعة ١٠): التاريخ 15/12/2026 كما في التطبيق؛ كان 2026-12-15 الخام.
  assert.equal(pushMessage(event, "u_fahad", "t").notification.body, "خرج «نجمة» من الإسطبل، فأُلغي حجزك (ركوب الخيل، 15/12/2026) بلا رسوم.");
  assert.equal(pushMessage(event, "u_fahad", "t", 1000, "en").notification.body, "نجمة left the stable, so your booking (ركوب الخيل, 15/12/2026) was canceled with no fee.");
  assert.equal(needs["horse.checkout"].includes("bookings"), true);
});

test("N-08: بعد الخروج لا يُنقل حجز مؤكد بعد تاريخ الخروج ولا يُسجَّل عليه «لم يحضر»، ولو بقي مؤكدًا من بيانات قديمة", () => {
  const { s, id } = horseBooking(base(), "2026-12-15");
  const out = applyCommand(s, admin, { action: "horse.checkout", id: H, requestId: "r32s_out2", data: { exitDate: "2026-12-10", exitReason: "customer_request" } }, at("2026-12-10"));
  // حجز قديم بقي «مؤكدًا» (قبل هذا الإصلاح) لخيل خرج.
  const legacy = { ...out, bookings: out.bookings.map((b) => b.id === id ? { ...b, status: "confirmed" } : b) } as State;
  assert.equal(result(() => run(legacy, admin, "booking.move", { date: "2026-12-16", time: "17:00" }, id, "2026-12-11T09:00:00Z")), HORSE_LEFT_BOOKING);
  assert.equal(result(() => run(legacy, employee, "booking.attendance", { attended: false }, id, "2026-12-15T14:05:00Z")), HORSE_LEFT_BOOKING);
  assert.equal(serverMessage("horseLeftBooking", "en"), "The horse has left the stable. This booking can't be rescheduled or have attendance recorded.");
});

/* ---------------- N-09: الحجز يتبع الخيل ---------------- */

test("N-09 (حكم المدير): بعد نقل الخيل يرى المالك الحالي الحجز المؤكد ورسومه، والسابق لا يرى إلا طلبه هو؛ والطلب المعلّق لا يُؤكَّد", () => {
  let { s, id } = horseBooking(base(), "2027-01-02");
  // طلب معلّق قديم من فهد (قبل C-39) في الحالة.
  const pending = { ...bk(s, id), id: "r32s_pending", status: "pending", date: "2027-01-03", createdByStaff: false, createdBy: "u_fahad" };
  s = { ...s, bookings: [...s.bookings, pending] } as State;
  const { boardingHistory: _h, accountCycles: _c, priorBoarding: _p, openingBalance: _o, ...h } = horse(s);
  s = applyCommand(s, admin, { action: "horse.save", id: H, requestId: "r32s_owner", data: { ...h, ownerId: "saad", ownerTransfer: "move" } }, at("2026-12-10"));
  assert.deepEqual([bk(s, id).ownerId, bk(s, id).ownerName, bk(s, "r32s_pending").ownerId], ["saad", "سعد", "fahad"]);
  // إسطبلي (T-153): وطلب فهد المعلّق الذي أُلغي مع النقل يبقى له يراه.
  assert.deepEqual(visibleState(s, fahad).bookings.map((b) => b.id), ["r32s_pending"]);
  assert.deepEqual(visibleState(s, saad).bookings.map((b) => b.id), [id]);
  // إسطبلي (T-091، متابعة النقل ٢١ ديسمبر): الطلب المعلّق يُلغى عند النقل ويُبلَّغ به صاحبه (كان يبقى معلّقًا لا يُؤكَّد).
  assert.deepEqual([bk(s, "r32s_pending").status, bk(s, "r32s_pending").ownerTransferred], ["cancelled", true]);
  assert.match(result(() => run(s, admin, "booking.review", { decision: "confirm" }, "r32s_pending")), /تمت مراجعة الحجز سابقًا/);
  const after = run(s, employee, "booking.attendance", { attended: false }, id, "2027-01-02T14:05:00Z");
  assert.deepEqual([claim(after, "fahad", "2027-01-02"), claim(after, "saad", "2027-01-02")], [0, 75]);
  assert.equal(visibleState(after, saad).bookings.find((b) => b.id === id)?.fee, 75);
});

/* ---------------- N-10: نقل الموعد يفحص حساب زيارات العضو نفسه ---------------- */

test("N-10: مالك خيل عليه رسوم زيارة غير مسددة لا ينقل حجز خيله بنفسه، والإدارة تنقله", () => {
  let s = base();
  const v = visit(s, "2026-12-11", "2026-12-09T09:00:00Z"); s = v.s;
  // الزائر ضيف صار حسابه مالكًا لخيل فهد (الحساب نفسه).
  const guestOwner: Actor = { uid: "u_guest", role: "owner", displayName: "ضيف", ownerRecordId: "fahad" };
  const hb = horseBooking(s, "2027-01-02", "2026-12-10T09:00:00Z"); s = hb.s;
  s = run(s, employee, "booking.attendance", { attended: false }, v.id, "2026-12-11T14:05:00Z");
  assert.equal(result(() => run(s, guestOwner, "booking.move", { date: "2027-01-04", time: "17:00" }, hb.id, "2026-12-12T09:00:00Z")),
    "عليك رسوم عدم حضور أو إلغاء متأخر غير مسددة، ويمكن تغيير الموعد بعد سدادها في الإسطبل");
  assert.equal(result(() => run(s, employee, "booking.move", { date: "2027-01-04", time: "17:00" }, hb.id, "2026-12-12T09:00:00Z")), "قُبل");
});

/* ---------------- N-11 وN-04 والصياغة ---------------- */

test("N-11: المبالغ في رسائل الخادم بفاصل الآلاف بالعربية والإنجليزية", () => {
  const msg = employeeChangesDue(1500);
  assert.equal(msg, "هذا التعديل يغيّر مبلغًا مسجّلًا في كشف الحساب (1,500.00 ر.س). اطلب من مالك الإسطبل أو نائبه إجراءه.");
  const details = describeServerMessage(msg);
  assert.equal(renderServerMessage(details, "en"), "This change alters an amount recorded in the statement (SAR 1,500.00). Ask the stable owner or deputy stable owner to make it.");
  assert.equal(renderServerMessage(details, "ar"), msg);
  assert.equal(renderServerMessage(describeServerMessage("المبلغ يتجاوز المستحق (12,345.50 ر.س)"), "en"), "Amount exceeds the 12,345.50 SAR due.");
});

test("N-04 (الصف 3): رسالتا الخادم بالنص المعتمد", () => {
  assert.equal(serverMessages.horseOwnerLockedStaff.ar, "تغيير مالك خيل له بنود في كشف الحساب أو حجز برسوم لمالك الإسطبل أو نائبه.");
  assert.equal(serverMessages.privateFeeBooking.ar, "على هذا الخيل حجز برسوم لم يُسجَّل حضوره. قبل تحويله إلى «ملك الإسطبل»: سجّل الحضور، أو ألغِ الحجز المؤكد، أو ارفض الطلب المعلّق.");
});

const sources = () => readdirSync("functions/src").filter((f) => f.endsWith(".ts")).map((f) => readFileSync("functions/src/" + f, "utf8"));
test("B-05 وصياغة الجولة ٣٢: لا «ملك خاص» ولا «سُدّد» ولا «متأخرات» في نصوص الخادم", () => {
  for (const text of sources()) assert.doesNotMatch(text, /ملك خاص|الملك الخاص/);
  const all = Object.values(serverMessages).map((m) => m.ar).join("\n");
  assert.match(all, /مصروفات خيل «ملك الإسطبل» على الإسطبل ولا تُضاف على المالك/);
  assert.doesNotMatch(all, /سُدّد|سُدد|متأخرات/);
  assert.match(all, /توجد دفعة مسجلة من رسوم إيواء هذا الشهر/);
  assert.match(all, /على المالك متأخر؛/);
});

/* ---------------- A-18: «من دفع» مصروف الخيل ---------------- */

const horseExpense = (paidBy: string, cost: number, extra: Record<string, unknown> = {}) => ({ name: "بيطري", cost, frequency: "once",
  allocationScope: "selected", horseIds: [H], expenseKind: "operating", chargedTo: "owner", incurredAt: "2026-12-10", paidBy, ...extra });
test("A-18: «الإسطبل» يسجل المصروف وسداده كاملًا بتاريخه؛ «غير مسدد» كما كان؛ «المالك مباشرة» بتكلفة صفر بلا توزيع", () => {
  const s = base();
  const stable = run(s, admin, "expense.save", horseExpense("stable", 200));
  const e = stable.expenses.find((x) => x.paidBy === "stable")!;
  const p = stable.expensePayments.find((x) => x.expenseId === e.id)!;
  assert.deepEqual([e.cost, e.chargedTo, e.allocations[H], e.lockedForPayments], [200, "owner", 200, true]);
  assert.deepEqual([p.id, p.amount, p.paidAt, p.period, p.status, p.expenseKind, p.performedBy], [e.id + "_payment", 200, "2026-12-10", "2026-12", "paid", "operating", "admin"]);
  assert.equal(claim(stable, "fahad", "2026-12-31"), 200);
  const unpaid = run(s, employee, "expense.save", horseExpense("unpaid", 120, { chargedTo: "stable" }));
  assert.deepEqual([unpaid.expenses.find((x) => x.paidBy === "unpaid")?.cost, unpaid.expensePayments.length], [120, 0]);
  const direct = run(s, employee, "expense.save", horseExpense("owner_direct", 0));
  const d = direct.expenses.find((x) => x.paidBy === "owner_direct")!;
  assert.deepEqual([d.cost, d.chargedTo, d.allocations, direct.expensePayments.length, claim(direct, "fahad", "2026-12-31")], [0, "stable", {}, 0, 0]);
  assert.equal(result(() => run(s, admin, "expense.save", horseExpense("owner_direct", 50))), "دفع المالك هذا المصروف مباشرة، فلا تُسجَّل له تكلفة على الإسطبل؛ اجعل التكلفة صفرًا");
  assert.equal(result(() => run(s, admin, "expense.save", horseExpense("bank", 50))), "حدد من دفع المصروف");
  assert.equal(result(() => run(s, admin, "expense.save", { ...horseExpense("stable", 50), frequency: "monthly", chargedTo: "stable", incurredAt: undefined })),
    "تحديد من دفع المصروف متاح لمصروف تشغيل لمرة واحدة على خيل محددة");
  assert.equal(result(() => run(s, admin, "expense.save", horseExpense("stable", 50, { incurredAt: "2026-12-20" }))), "لا يمكن تسجيل سداد بتاريخ مستقبلي");
  // بلا الحقل: كما كان.
  const legacy = run(s, admin, "expense.save", { ...horseExpense("", 80), paidBy: undefined });
  assert.deepEqual([legacy.expenses.some((x) => "paidBy" in x), legacy.expensePayments.length], [false, 0]);
  for (const key of ["expensePaidByChoose", "expensePaidByScope", "expenseOwnerDirectCost"] as const) assert.ok(serverMessage(key, "en"));
});

/* ---------------- D-06: فهرس العضوية يحمل primary ---------------- */

test("D-06 (الصف 50): فهرس العضوية يحمل primary من العضوية، والعميل لا يكتبه", () => {
  assert.deepEqual(membershipIndex("إسطبل", { role: "admin", primary: true }), { stableName: "إسطبل", role: "admin", disabled: false, primary: true });
  assert.deepEqual(membershipIndex("إسطبل", { role: "admin" }), { stableName: "إسطبل", role: "admin", disabled: false, primary: false });
  const rules = readFileSync("firestore.rules", "utf8");
  assert.match(rules, /match \/users\/\{userId\}\/memberships\/\{stableId\} \{\s*allow read: [^\n]+\n\s*allow write: if false;\s*\}/);
  // ensureProfile يقارن الفهرس كله بما يحسبه، فيصلح فهرسًا قديمًا بلا primary.
  const index = readFileSync("functions/src/index.ts", "utf8");
  assert.match(index, /membershipIndex\(/);
});
