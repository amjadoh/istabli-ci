// إسطبلي (الجولة ٣٢، الإصلاح): اختبارات إصلاح بنود المراجعة R-1/R-2 (الحجز يتبع الخيل وإشعار صاحب الرسوم الآن)، R-6 (عكس رسوم
// شهر مقفل لا يُنشئ سطر «أشهر سابقة»)، R-4 (تنبيه تغيير المالك على كل المتبقي)، R-5 (سطر «خرج الخيل» في «حجوزاتي»).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyCommand, emptyState, visibleState, type Actor, type Row, type State } from "../functions/src/domain";
import { horseAccount } from "../functions/src/accounts";
import { bookingOnHorseAccount, bookingPolicy, HORSE_SAVE_BOOKING_STATUSES } from "../functions/src/services";
import { bookingEvent, pushRecipients } from "../functions/src/push-events";
import { financialSummary } from "../functions/src/finance";
import { needs } from "../functions/src/operate-needs";
import { businessDay } from "../functions/src/dates";
import { ownerChangeWarning } from "../src/billing-start";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const fahad: Actor = { uid: "u_fahad", role: "owner", displayName: "فهد", ownerRecordId: "fahad" };
const saad: Actor = { uid: "u_saad", role: "owner", displayName: "سعد", ownerRecordId: "saad" };
const H = "r32f_horse";
const at = (day: string) => day + "T09:00:00Z";
let n = 0;
const run = (s: State, a: Actor, action: string, data: Record<string, any> = {}, id?: string, now = "2026-12-10T09:00:00Z") =>
  applyCommand(s, a, { action, requestId: `r32f_${++n}`, id, data: action === "booking.create" && !("expectedPolicy" in data)
    ? { ...data, expectedPolicy: bookingPolicy(s.services.find((x) => x.id === data.serviceId)!, Number(data.expectedPrice || 0), "owner").text } : data }, now);
const ride = { kind: "booking", name: "ركوب الخيل", description: "", visitorPrice: 150, ownerPrice: 150, ownerFree: false,
  duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "08:00", to: "20:00", capacity: 3, policy: { freeHours: 12, noShow: "percent", percent: 50 } };
const base = (extra: Partial<State> = {}) => {
  const s0 = Object.assign(emptyState(), { owners: [{ id: "fahad", displayName: "فهد" }, { id: "saad", displayName: "سعد" }] }, extra) as State;
  const s = applyCommand(s0, admin, { action: "horse.save", requestId: H, data: { name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-12-01",
    dueDate: "2027-01-01", boardingFee: 0, billingPolicy: "full_month", paymentTiming: "end", feeding: [] } }, at("2026-12-01"));
  return applyCommand(s, admin, { action: "service.save", requestId: "r32f_ride", data: ride }, at("2026-12-01"));
};
const bk = (s: State, id: string) => s.bookings.find((b) => b.id === id)!;
const horse = (s: State) => s.horses.find((h) => h.id === H)!;
const book = (s: State, date: string, time: string, a: Actor = employee, now = "2026-12-05T09:00:00Z") => {
  const next = run(s, a, "booking.create", { serviceId: "r32f_ride", horseId: H, date, time, acceptPolicy: true, expectedPrice: 150 }, undefined, now);
  return { s: next, id: next.bookings[next.bookings.length - 1].id as string };
};
const changeOwner = (s: State, owner: string, day = "2026-12-12") => {
  const { boardingHistory: _h, accountCycles: _c, priorBoarding: _p, openingBalance: _o, ...h } = horse(s);
  return applyCommand(s, admin, { action: "horse.save", id: H, requestId: `r32f_owner_${++n}`, data: { ...h, ownerId: owner, ownerTransfer: "move" } }, at(day));
};
const members = [
  { id: "u_fahad", role: "owner", ownerRecordId: "fahad", disabled: false, membershipApproved: true },
  { id: "u_saad", role: "owner", ownerRecordId: "saad", disabled: false, membershipApproved: true },
];

test("R-1/R-2 (تبدّل في T-153): القادم وحده ينتقل مع تغيير المالك؛ وما فات (حضر، لم يحضر ولو أُلغيت رسومه، إلغاء متأخر) والطلب المعلّق باسم صاحبه، ومبلغه على سعد", () => {
  let s = base();
  const attended = book(s, "2026-12-06", "09:00"); s = attended.s;
  const noShow = book(s, "2026-12-07", "09:00"); s = noShow.s;
  const waived = book(s, "2026-12-08", "09:00"); s = waived.s;
  const late = book(s, "2026-12-14", "09:00", employee); s = late.s;
  const upcoming = book(s, "2026-12-20", "09:00"); s = upcoming.s;
  // طلب معلّق من فهد قبل الجولة ٣٢ (المالك لا ينشئ حجزًا اليوم): يُكتب كما تركته البيانات القديمة.
  const pending = book(s, "2026-12-21", "09:00"); s = pending.s;
  Object.assign(bk(s, pending.id), { status: "pending", createdByStaff: false, createdBy: "u_fahad" });
  s = run(s, employee, "booking.attendance", { attended: true }, attended.id, "2026-12-06T10:00:00Z");
  s = run(s, employee, "booking.attendance", { attended: false }, noShow.id, "2026-12-07T10:00:00Z");
  s = run(s, employee, "booking.attendance", { attended: false }, waived.id, "2026-12-08T10:00:00Z");
  s = run(s, admin, "booking.fee.waive", { reason: "ظرف" }, waived.id, "2026-12-09T09:00:00Z");
  // إلغاء متأخر من المالك (أقل من ١٢ ساعة قبل الموعد) يسجّل رسومًا على كشف الخيل.
  s = run(s, fahad, "booking.cancel", { expectedFee: 75 }, late.id, "2026-12-13T22:00:00Z");
  assert.deepEqual([bk(s, attended.id).status, bk(s, noShow.id).status, bk(s, waived.id).status, bk(s, late.id).status, bk(s, pending.id).status],
    ["attended", "no_show", "no_show", "late_cancelled", "pending"]);
  const past = [attended.id, noShow.id, waived.id, late.id], left = [...past, pending.id].sort();
  const after = changeOwner(s, "saad");
  assert.equal(bk(after, upcoming.id).ownerId, "saad");
  for (const id of past) {
    assert.deepEqual(bk(after, id), { ...bk(s, id), ...(id === waived.id ? {} : { moneyMoved: true }) }, id + ": كما هي، ومعها أن مبلغها انتقل (T-157)");
    assert.equal(bookingOnHorseAccount(bk(after, id)), true, id);
  }
  const total = (x: State, owner?: string) => horseAccount(x, horse(x), "2026-12-13", undefined, owner).items.filter((i) => i.id.startsWith("service_charge_")).reduce((k, i) => k + i.amount, 0);
  assert.deepEqual([total(after), total(after, "fahad")], [total(s), 0], "المبالغ كلها على سعد كما كانت");
  assert.equal(bk(after, pending.id).ownerId, "fahad", "الطلب المعلّق يبقى لمن طلبه (round 31)");
  assert.deepEqual(visibleState(after, saad).bookings.map((b) => b.id).sort(), [upcoming.id], "المالك الحالي يرى القادم وحده");
  // إسطبلي (T-153): وفهد يرى حجوزاته الماضية وطلبه الذي أُلغي مع النقل، ولا يرى ما انتقل.
  assert.deepEqual(visibleState(after, fahad).bookings.map((b) => b.id).sort(), left, "المالك السابق لا يرى إلا ما بقي باسمه");
  // الطلب المعلّق لا يُؤكَّد بعد تغيير المالك (حكم الجولة ٣١ كما هو).
  assert.throws(() => run(after, admin, "booking.review", { status: "confirmed" }, pending.id, "2026-12-13T09:00:00Z"));
});

test("R-1/R-2: حجز بلا مال على الكشف (حضر مجانًا، ملغي بلا رسوم) لا يتبع الخيل؛ وhorse.save يقرأ حالات الحجز اللازمة", () => {
  assert.equal(bookingOnHorseAccount({ who: "owner", status: "attended", price: 0 }), false);
  assert.equal(bookingOnHorseAccount({ who: "owner", status: "no_show", fee: 0 }), false);
  assert.equal(bookingOnHorseAccount({ who: "owner", status: "cancelled" }), false);
  assert.equal(bookingOnHorseAccount({ who: "owner", status: "pending", price: 150 }), false);
  assert.equal(bookingOnHorseAccount({ who: "visitor", status: "no_show", fee: 75 }), false);
  assert.deepEqual([...HORSE_SAVE_BOOKING_STATUSES].sort(), ["attended", "confirmed", "late_cancelled", "no_show", "pending"]);
  assert.equal(needs["horse.save"].includes("bookings"), true);
  const index = readFileSync("functions/src/index.ts", "utf8");
  assert.match(index, /for \(const status of HORSE_SAVE_BOOKING_STATUSES\)\s*\n\s*snaps\.push\(await tx\.get\(ref\.where\("horseId", "==", c\.id\)\.where\("status", "==", status\)\.limit\(4001\)\)\)/);
});

test("R-2 (تبدّل في T-153): إشعار إلغاء الرسوم لصاحب الحجز المكتوب فيه: ما انتقل كُتب باسم الجديد، وما بقي لفهد لا يصل مبلغه وسببه سعدًا", () => {
  const stale = { who: "owner", status: "no_show", fee: 75, ownerId: "fahad", createdBy: "u_fahad", horseId: H, feeWaiver: { reason: "س", amount: 75 } };
  assert.deepEqual(pushRecipients(bookingEvent("fee_waived", "st", "b", stale), members as any), ["u_fahad"]);
  const moved = { ...stale, ownerId: "saad", ownerChangedAt: "2026-12-13T09:00:00Z" };
  assert.deepEqual(pushRecipients(bookingEvent("fee_waived", "st", "b", moved), members as any), ["u_saad"]);
  assert.equal(bookingEvent("fee_waived", "st", "b", moved).bookerId, undefined, "لا يُشعَر من حجز قبل النقل");
  // الطلب المعلّق ونحوه لمن طلبه.
  const req = { who: "owner", status: "rejected", ownerId: "fahad", horseId: H };
  assert.deepEqual(pushRecipients(bookingEvent("booking_rejected", "st", "b", req), members as any), ["u_fahad"]);
  const server = readFileSync("functions/src/push-server.ts", "utf8");
  assert.match(server, /bookingEvent\(kind,event\.params\.sid,event\.params\.id,b\)/);
});

test("R-6: إلغاء رسوم شهر مقفل في الشهر التالي: ما يحسبه الإسطبل = ما على المالك، كل مبلغ مرة، والتقارير المقفلة كما هي (ثلاثة أشهر)", () => {
  const walk = { id: "walk", kind: "horse", name: "تمشية", billing: "monthly", price: 75, unit: "" };
  let s = base({ services: [walk] } as Partial<State>);
  const b = book(s, "2026-12-11", "17:00"); s = b.s;
  s = run(s, employee, "booking.attendance", { attended: false }, b.id, "2026-12-11T14:05:00Z");
  assert.equal(Number(bk(s, b.id).fee), 75);
  // يناير: خدمة شهرية 75 (= الرسوم الملغاة)، ثم إلغاء رسوم ديسمبر المقفل.
  s = applyCommand(s, admin, { action: "horse.services.save", id: H, requestId: "r32f_walk", data: { services: [{ serviceId: "walk", price: 75 }] } }, at("2027-01-02"));
  const decClosed = structuredClone(s.financialPeriods.find((p) => p.id === "2026-12"));
  assert.equal(decClosed?.closed, true);
  s = run(s, admin, "booking.fee.waive", { reason: "قرار" }, b.id, "2027-01-06T09:00:00Z");
  // فبراير: أول حفظ للخيل يقفل يناير، ولا يُنشئ سطر «أشهر سابقة» ليناير.
  const { boardingHistory: _h, accountCycles: _c, priorBoarding: _p, openingBalance: _o, ...h } = horse(s);
  s = applyCommand(s, admin, { action: "horse.save", id: H, requestId: "r32f_feb", data: { ...h, notes: "فبراير" } }, at("2027-02-10"));
  const jan = s.financialPeriods.find((p) => p.id === "2027-01");
  assert.equal(jan?.closed, true);
  assert.deepEqual(horse(s).priorBoarding || [], [], "لا سطر «أشهر سابقة» (عكس الرسوم ليس نقصًا في خدمات يناير)");
  assert.deepEqual(s.financialPeriods.find((p) => p.id === "2026-12"), decClosed, "تقرير ديسمبر المقفل كما هو");
  const row = (m: string) => ((financialSummary(s, m, "2027-02-10").horses || []) as Row[]).find((r) => r.id === H)!;
  const counted = (m: string) => Number(row(m).serviceExpected || 0) + Number(row(m).priorServices || 0) + Number(row(m).priorBoarding || 0) + Number(row(m).expected || 0);
  // ديسمبر 75 (الرسوم)، يناير 75 − 75 (الخدمة ناقص العكس)، فبراير 75.
  assert.deepEqual(["2026-12", "2027-01", "2027-02"].map(counted), [75, 0, 75]);
  const owed = horseAccount(s, horse(s), "2027-02-10", "2027-02-28").items.reduce((k, i) => k + i.amount, 0);
  assert.equal(owed, 150, "على المالك: خدمة يناير وخدمة فبراير، والرسوم ملغاة");
  assert.equal(["2026-12", "2027-01", "2027-02"].reduce((k, m) => k + counted(m), 0), owed, "ما يحسبه الإسطبل = ما على المالك");
});

test("R-4: تنبيه تغيير المالك يظهر لأي بند مسجل غير مسدد (لم يحل موعده) ويعرض كل المتبقي على الخيل", () => {
  const today = businessDay(new Date().toISOString());
  const month = today.slice(0, 7);
  const s = emptyState();
  s.owners = [{ id: "o1", displayName: "فهد" }, { id: "o2", displayName: "سعد" }];
  const h: Row = { id: "a", name: "خيل a", ownerId: "o1", ownerName: "فهد", status: "boarding", entryDate: month + "-01", dueDate: month + "-01",
    paymentTiming: "end", billingPolicy: "full_month", boardingFee: 1000 };
  s.horses = [h];
  // إسطبلي (D-021، T-036): النص صار أثر اختيار مالك الإسطبل («move» هنا)، والحجز ينعد لو عليه رسوم.
  assert.match(ownerChangeWarning(s, { ...h, ownerId: "o2", ownerTransfer: "move" }, today, "admin"),
    /ينتقل إلى سعد: المتبقي على هذا الخيل 1,000\.00 ر\.س\. ويبقى لدى فهد ما دفعه فقط\./);
  s.bookings = [{ id: "b1", horseId: "a", who: "owner", status: "confirmed", date: "2199-01-01", time: "17:00", price: 100 }];
  assert.match(ownerChangeWarning(s, { ...h, ownerId: "o2", ownerTransfer: "move" }, today, "admin"), /المتبقي على هذا الخيل 1,000\.00 ر\.س، و1 من الحجوزات القادمة برسوم/);
});

test("R-5: «حجوزاتي» تعرض سطر خروج الخيل للحجز الذي ألغاه الإخراج (horseLeft من الخادم)", () => {
  const ui = readFileSync("src/services-ui.tsx", "utf8");
  const my = ui.slice(ui.indexOf("export function MyBookings"), ui.indexOf("export function MyBookings") + 6000);
  assert.match(my, /b\.horseLeft \? message\("bookingCanceledHorseLeft", \{ horse: b\.horseName \|\| "" \}\) : b\.ownerTransferred \? message\("bookingCanceledOwnerTransfer", \{ horse: b\.horseName \|\| "" \}\) : <>\{message\("cancelledByStable"\)\}/);
  // الخادم يكتب horseLeft واسم الخيل على الحجز الملغى بالإخراج.
  let s = base();
  const b = book(s, "2026-12-15", "17:00"); s = b.s;
  const out = applyCommand(s, admin, { action: "horse.checkout", id: H, requestId: "r32f_out", data: { exitDate: "2026-12-10", exitReason: "customer_request" } }, at("2026-12-10"));
  assert.deepEqual([bk(out, b.id).status, bk(out, b.id).horseLeft, bk(out, b.id).horseName], ["cancelled", true, "نجمة"]);
});
