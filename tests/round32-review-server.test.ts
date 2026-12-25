// إسطبلي (الجولة ٣٢، الإصلاح): اختبارات انحدار مراجعة الجولة ٣٢ المستقلة (round-32 review regression tests)، كما كتبها المراجع دون تعديل.
// إسطبلي (D-021، ٢١ ديسمبر): تغيير مالك خيل عليه مبلغ أو حجز صار يطلب اختيار مالك الإسطبل؛ الاختبار يرسل «move» (المبلغ ينتقل)، وهو السلوك اللي يتأكد منه.
// مراجعة الجولة ٣٢ المستقلة (غير مودعة): اختبارات إثبات. كل اختبار هنا يؤكد السلوك المطلوب بحكم المدير؛ الفاشل منها خلل قائم.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, visibleState, type Actor, type State } from "../functions/src/domain";
import { horseAccount } from "../functions/src/accounts";
import { bookingPolicy, serviceRevenue } from "../functions/src/services";
import { bookingEvent, bookingTransition, pushRecipients } from "../functions/src/push-events";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const fahad: Actor = { uid: "u_fahad", role: "owner", displayName: "فهد", ownerRecordId: "fahad" };
const saad: Actor = { uid: "u_saad", role: "owner", displayName: "سعد", ownerRecordId: "saad" };
const H = "r32r_horse";
const at = (day: string) => day + "T09:00:00Z";
let n = 0;
const run = (s: State, a: Actor, action: string, data: Record<string, any> = {}, id?: string, now = "2026-12-10T09:00:00Z") =>
  applyCommand(s, a, { action, requestId: `r32r_${++n}`, id, data: action === "booking.create" && !("expectedPolicy" in data)
    ? { ...data, expectedPolicy: bookingPolicy(s.services.find((x) => x.id === data.serviceId)!, Number(data.expectedPrice || 0), "owner").text } : data }, now);
const ride = { kind: "booking", name: "ركوب الخيل", description: "", visitorPrice: 150, ownerPrice: 150, ownerFree: false,
  duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "16:00", to: "20:00", capacity: 3, policy: { freeHours: 12, noShow: "percent", percent: 50 } };
const base = () => {
  const s0 = Object.assign(emptyState(), { owners: [{ id: "fahad", displayName: "فهد" }, { id: "saad", displayName: "سعد" }] }) as State;
  const s = applyCommand(s0, admin, { action: "horse.save", requestId: H, data: { name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-12-01",
    dueDate: "2027-01-01", boardingFee: 0, billingPolicy: "full_month", paymentTiming: "end", feeding: [] } }, at("2026-12-01"));
  return applyCommand(s, admin, { action: "service.save", requestId: "r32r_ride", data: ride }, at("2026-12-01"));
};
const bk = (s: State, id: string) => s.bookings.find((b) => b.id === id)!;
const horse = (s: State) => s.horses.find((h) => h.id === H)!;
const claim = (s: State, owner: string, day: string) => Math.round(s.horses.filter((h) => h.ownerId === owner)
  .reduce((m, h) => m + horseAccount(s, h, day, "2027-02-28").items.reduce((k, i) => k + i.remaining, 0), 0) * 100) / 100;
const members = [
  { id: "u_fahad", role: "owner", ownerRecordId: "fahad", disabled: false, membershipApproved: true },
  { id: "u_saad", role: "owner", ownerRecordId: "saad", disabled: false, membershipApproved: true },
];
/** حجز مؤكد لخيل فهد تنشئه الإدارة، ثم «لم يحضر» برسوم 75، ثم تنقل الإدارة الخيل إلى سعد. */
const feeThenOwnerChange = () => {
  let s = run(base(), employee, "booking.create", { serviceId: "r32r_ride", horseId: H, date: "2026-12-11", time: "17:00", acceptPolicy: true, expectedPrice: 150 });
  const id = s.bookings[s.bookings.length - 1].id as string;
  s = run(s, employee, "booking.attendance", { attended: false }, id, "2026-12-11T14:05:00Z");
  const { boardingHistory: _h, accountCycles: _c, priorBoarding: _p, openingBalance: _o, ...h } = horse(s);
  s = applyCommand(s, admin, { action: "horse.save", id: H, requestId: "r32r_owner", data: { ...h, ownerId: "saad", ownerTransfer: "move" } }, at("2026-12-12"));
  return { s, id };
};

test("R-1 (N-09 مع C-01): رسوم «لم يحضر» انتقلت مع الخيل إلى كشف سعد، والحجز نفسه لا يراه سعد", () => {
  const { s, id } = feeThenOwnerChange();
  // الرسوم صارت على كشف المالك الحالي (الكشف يتبع الخيل).
  assert.deepEqual([claim(s, "saad", "2026-12-12"), claim(s, "fahad", "2026-12-12")], [75, 0]);
  // حكم المدير: «الحجز يتبع الخيل: يراه المالك الحالي». الحجز بقي باسم فهد (horse.save ينقل المؤكد وحده).
  assert.equal(bk(s, id).ownerId, "saad", "الحجز «لم يحضر» يبقى باسم المالك السابق");
  assert.deepEqual(visibleState(s, saad).bookings.map((b) => b.id), [id], "المالك الحالي لا يرى حجزًا رسومه على كشفه");
});

test("R-2 (C-01 مع N-09): إشعار «إلغاء رسوم عدم الحضور» يصل إلى المالك السابق لا إلى من الرسوم على كشفه", () => {
  const { s, id } = feeThenOwnerChange();
  const after = run(s, admin, "booking.fee.waive", { reason: "ظرف صحي" }, id, "2026-12-13T09:00:00Z");
  assert.equal(claim(after, "saad", "2026-12-13"), 0, "الإلغاء أزال الرسوم من كشف سعد");
  const kind = bookingTransition(bk(s, id), bk(after, id));
  assert.equal(kind, "fee_waived");
  const recipients = pushRecipients(bookingEvent(kind!, "st", id, bk(after, id)), members as any);
  // المتوقع: سعد (الرسوم كانت على كشفه). الحاصل: فهد يستلم المبلغ والسبب لخيل لم يعد له.
  assert.deepEqual(recipients, ["u_saad"]);
});

test("R-3 (تحقق، C-01 شهر مقفل): الإلغاء أول أمر مالي في يناير يقفل ديسمبر بالرسوم، ثم يعكسها في يناير", () => {
  let s = run(base(), employee, "booking.create", { serviceId: "r32r_ride", horseId: H, date: "2026-12-11", time: "17:00", acceptPolicy: true, expectedPrice: 150 });
  const id = s.bookings[s.bookings.length - 1].id as string;
  s = run(s, employee, "booking.attendance", { attended: false }, id, "2026-12-11T14:05:00Z");
  const after = run(s, admin, "booking.fee.waive", { reason: "قرار" }, id, "2027-01-06T09:00:00Z");
  const dec = after.financialPeriods.find((p) => p.id === "2026-12");
  assert.equal(dec?.closed, true);
  const row = ((dec?.summary?.horses || []) as any[]).find((r) => r.id === H);
  assert.equal(Number(row?.serviceExpected || 0), 75, "تقرير ديسمبر المقفل يحمل الرسوم");
  // إسطبلي (D-134): العكس داخل إيراد الخدمات نفسه بالسالب؛ كانت له دالة مستقلة (chargeReversals).
  assert.deepEqual([serviceRevenue(horse(after), "2026-12"), serviceRevenue(horse(after), "2027-01"), claim(after, "fahad", "2027-01-06")], [75, -75, 0]);
});

test("R-6 (Codex ٢، C-01 شهر مقفل): عكس رسوم في شهر يساوي خدماته الشهرية لا يجعل تلك الخدمات «أشهرًا سابقة» تُحسب مرة ثانية", async () => {
  const { priorBoardingPlan } = await import("../functions/src/prior-boarding");
  // خيل بلا رسوم إيواء، وخدمة شهرية 80 من يناير، ورسوم عدم حضور 80 في ديسمبر أُلغيت في يناير بعد إقفال ديسمبر (reversalDate).
  const h: any = { id: H, name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-12-01", dueDate: "2026-12-01",
    boardingFee: 0, billingPolicy: "full_month", paymentTiming: "start",
    services: [{ serviceId: "walk", name: "تمشية", billing: "monthly", history: [{ month: "2027-01", price: 80 }] }],
    serviceCharges: [{ id: "booking_no_show_b1", source: "booking", bookingId: "b1", serviceId: "r", name: "رسوم عدم حضور", unit: "session",
      quantity: 1, unitPrice: 80, amount: 80, date: "2026-12-11", cancelled: true, reversalDate: "2027-01-06", feeWaived: true }] };
  assert.equal(serviceRevenue(h, "2027-01"), 0, "تقرير يناير المقفل يحفظ صافي خدمات 0");
  const s = Object.assign(emptyState(), { horses: [h], owners: [{ id: "fahad", displayName: "فهد" }],
    financialPeriods: [
      { id: "2026-12", closed: true, summary: { horses: [{ id: H, expected: 0, serviceExpected: 80 }] } },
      { id: "2027-01", closed: true, summary: { horses: [{ id: H, expected: 0, serviceExpected: 0 }] } },
    ] }) as State;
  const plan = priorBoardingPlan(s, h, h, "2027-02-10");
  // خدمة يناير الشهرية (80) محسوبة في تقرير يناير (80 خدمة − 80 عكس)؛ لا تُعترف مرة ثانية في فبراير.
  assert.deepEqual(plan.entries.filter((e) => e.month === "2027-01"), [], JSON.stringify(plan));
});
