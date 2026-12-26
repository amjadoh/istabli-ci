// إسطبلي (الجولة ٣٣، المسار F2: الخدمات): نوعا الخدمة «خدمة للخيل» و«حجوزات ومواعيد» (V-16، الصف 69)، وزر الفريق «تأكيد الحجز»
// (3-13، glossary.md:115)، و«تنتظر التأكيد» لا يظهر صفرًا (ورقة العين ٣٢)، و«خدمات اليوم» بترتيب الوقت (م٤-02)،
// و«إلغاء الرسوم» لنائب مالك الإسطبل لا للموظف ولو كان شهر الحجز مقفلًا (فجوة التجارب).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { applyCommand, emptyState, type Actor, type Row, type State } from "../functions/src/domain";
import { businessDay } from "../functions/src/dates";
import { bookingPolicy } from "../functions/src/services";
import { registerHooks } from "node:module";
import { canWaiveFee } from "../src/booking-confirm";
import { ar } from "../src/i18n/ar";

// ملفات الواجهة تستورد CSS؛ في الاختبار يُستبدل بوحدة فارغة كي تُعرض المكوّنات نفسها. (services-ui.tsx يستورد خدمة Firebase
// فلا يُحمَّل هنا؛ يُختبر مصدره كما في round32-s2-services.)
registerHooks({ load: (url, context, next) => url.endsWith(".css") ? { format: "module", source: "", shortCircuit: true } : next(url, context) });
const services = readFileSync("src/services-ui.tsx", "utf8");
const { ServiceDayPanel, byTime, timeMinutes } = await import("../src/service-day");
const { OwnerToday } = await import("../src/owner-collection");

const plain = (text: string) => text.replace(/[⁦-⁩‎‏]/g, "");
const act = async () => true;
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل", primary: true } as Actor;
const deputy: Actor = { uid: "deputy", role: "admin", displayName: "خالد النائب", primary: false } as Actor;
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const guest: Actor = { uid: "u_guest", role: "visitor", displayName: "ضيف" };

/* ---------------- V-16: نوعا الخدمة ---------------- */

test("V-16 (الصف 69): قسم الكتالوج وخيار نوع الخدمة الجديدة «خدمة للخيل» / «حجوزات ومواعيد»، بلا «حجز للملاك والزوار»", () => {
  assert.match(services, /options=\{\[\["horse", message\("horseService"\)\], \["booking", message\("bookingsForOwnersAndVisitors"\)\]\]\}/);
  assert.match(services, /<div className="svc-sec"><span>\{message\("bookingsForOwnersAndVisitors"\)\}<\/span><small>\{message\("byAppointment"\)\}<\/small><\/div>/);
  assert.equal(ar.bookingsForOwnersAndVisitors, "حجوزات ومواعيد");
  assert.equal(ar.horseService, "خدمة للخيل");
  assert.equal(ar.ownersAndVisitorsBookFromTheSchedule.includes("يحجز الزوار"), true, "الصف 177: الزوار يحجزون، والمالك ينسّق بواتساب");
  // لا نص في ملفات المسار ولا في قيم المفاتيح يقسم الخدمات بـ«حجز للملاك والزوار».
  for (const file of ["src/services-ui.tsx", "src/service-day.tsx", "src/tour-steps.ts", "src/i18n/ar.ts"])
    assert.doesNotMatch(readFileSync(file, "utf8"), /حجز للملاك والزوار/, file);
});

/* ---------------- 3-13: «تأكيد الحجز» ---------------- */

test("3-13 (glossary.md:115): زر الفريق على طلب الحجز المعلّق «تأكيد الحجز» لا «تأكيد»", () => {
  assert.match(services, /\("booking\.review", b\.id, \{ decision: "confirm" \}\)\}>\{message\("confirmTheBooking"\)\}<\/button>/);
  assert.doesNotMatch(services, /message\("confirm"\)/);
  assert.equal(ar.confirmTheBooking, "تأكيد الحجز");
});

/* ---------------- «تنتظر التأكيد» وترتيب الوقت ---------------- */

const today = businessDay(new Date().toISOString());
function scheduledDay(pending: boolean[]): State {
  const s = emptyState();
  s.horses = [
    { id: "h1", name: "نجمة", ownerId: "o1", status: "boarding", serviceCharges: [
      { id: "c1", source: "scheduled", scheduledFor: today, time: "01:00", name: "سباحة", pending: pending[0], version: 0 }] },
    { id: "h2", name: "ريم", ownerId: "o1", status: "boarding", serviceCharges: [
      { id: "c2", source: "scheduled", scheduledFor: today, time: "00:45", name: "مشاية", pending: pending[1], version: 0 }] },
  ];
  return s;
}

test("ورقة العين ٣٢: «0 تنتظر التأكيد» لا يظهر؛ العدد يظهر حين يوجد معلّق", () => {
  const none = plain(renderToStaticMarkup(createElement(ServiceDayPanel, { state: scheduledDay([false, false]), act, role: "admin" })));
  assert.doesNotMatch(none, /تنتظر التأكيد<\/p>/);
  assert.doesNotMatch(none, /<p>0 /);
  const one = plain(renderToStaticMarkup(createElement(ServiceDayPanel, { state: scheduledDay([true, false]), act, role: "admin" })));
  assert.match(one, /<p>1 تنتظر التأكيد<\/p>/);
  const empty = plain(renderToStaticMarkup(createElement(ServiceDayPanel, { state: emptyState(), act, role: "admin" })));
  assert.match(empty, new RegExp(ar.noServicesRecordedForThisDay));
});

test("م٤-02: «خدمات اليوم» بترتيب الوقت تصاعديًا عند الفريق ومالك الخيل (00:30 قبل 01:00)", () => {
  assert.equal(timeMinutes("00:30"), 30);
  assert.equal(timeMinutes("1:00"), 60);
  assert.equal(timeMinutes(undefined), 24 * 60, "بلا وقت في الآخر");
  assert.deepEqual(byTime([{ t: "13:00" }, { t: "01:00" }, { t: "00:30" }, { t: "9:15" }], (x) => x.t).map((x) => x.t), ["00:30", "01:00", "9:15", "13:00"]);
  // الفريق: لوحة «خدمات اليوم».
  const staff = plain(renderToStaticMarkup(createElement(ServiceDayPanel, { state: scheduledDay([true, true]), act, role: "admin" })));
  assert.ok(staff.indexOf("مشاية") < staff.indexOf("سباحة"), staff);
  // مالك الخيل: الحجزان (01:00 ثم 00:30 في التجربة) والمواعيد المجدولة سطر واحد بالترتيب.
  const s = scheduledDay([false, false]);
  s.bookings = [
    { id: "b1", ownerId: "o1", date: today, time: "01:00", status: "confirmed", serviceName: "Arena", horseName: "نجمة" },
    { id: "b2", ownerId: "o1", date: today, time: "00:30", status: "attended", serviceName: "Arena", horseName: "نجمة" },
  ];
  const html = renderToStaticMarkup(createElement(OwnerToday, { state: s, ownerId: "o1", day: today, onServices: () => {} })), owner = html.replace(/<[^>]*>/g, "").replace(/[\u2066-\u2069]/g, "");
  const order = ["Arena · نجمة · 00:30", "مشاية", "سباحة", "Arena · نجمة · 01:00"].map((x) => owner.indexOf(x));
  assert.ok(order.every((x) => x >= 0), owner);
  assert.deepEqual([...order].sort((a, b) => a - b), order, owner);
});

/* ---------------- إلغاء الرسوم لنائب مالك الإسطبل ---------------- */

let n = 0;
const run = (s: State, a: Actor, action: string, data: Record<string, any> = {}, id?: string, now = "2026-11-10T09:00:00Z") =>
  applyCommand(s, a, { action, requestId: `r33f2_${++n}`, id, data: action === "booking.create"
    ? { ...data, expectedPolicy: bookingPolicy(s.services.find((x) => x.id === data.serviceId)!, Number(data.expectedPrice || 0), data.who === "owner" ? "owner" : "visitor").text } : data }, now);
const ride = { kind: "booking", name: "ركوب الخيل", description: "", visitorPrice: 150, ownerPrice: 150, ownerFree: false,
  duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "16:00", to: "20:00", capacity: 3, policy: { freeHours: 12, noShow: "percent", percent: 50 } };
function stable() {
  const s0 = Object.assign(emptyState(), { owners: [{ id: "fahad", displayName: "فهد" }] }) as State;
  const s = applyCommand(s0, admin, { action: "horse.save", requestId: "r33f2_horse", data: { name: "نجمة", ownerId: "fahad", status: "boarding",
    entryDate: "2026-11-01", dueDate: "2026-12-01", boardingFee: 0, billingPolicy: "full_month", paymentTiming: "end", feeding: [] } }, "2026-11-01T09:00:00Z");
  return applyCommand(s, admin, { action: "service.save", requestId: "r33f2_ride", data: ride }, "2026-11-01T09:00:00Z");
}
function noShow(owner: boolean) {
  let s = owner
    ? run(stable(), employee, "booking.create", { serviceId: "r33f2_ride", who: "owner", horseId: "r33f2_horse", date: "2026-11-11", time: "17:00", acceptPolicy: true, expectedPrice: 150 })
    : run(stable(), guest, "booking.create", { serviceId: "r33f2_ride", date: "2026-11-11", time: "17:00", acceptPolicy: true, expectedPrice: 150 });
  const id = s.bookings[s.bookings.length - 1].id as string;
  if (!owner) s = run(s, admin, "booking.review", { decision: "confirm" }, id);
  s = run(s, employee, "booking.attendance", { attended: false }, id, "2026-11-11T14:05:00Z");
  return { s, id };
}

test("فجوة التجارب: «إلغاء الرسوم» يظهر لنائب مالك الإسطبل (admin بلا primary) وللموظف (D-128، P-031)، ولو كان شهر الحجز مقفلًا", () => {
  const day = businessDay(new Date().toISOString());
  for (const owner of [false, true]) {
    const { s, id } = noShow(owner);
    for (const closed of [false, true]) {
      const state = closed ? { ...s, financialPeriods: [{ id: "2026-11", closed: true }] } as State : s;
      const b = state.bookings.find((x) => x.id === id)!;
      assert.equal(b.status, "no_show");
      assert.ok(Number(b.fee) > 0);
      const label = `${owner ? "مالك خيل" : "زائر"}${closed ? "، شهر مقفل" : ""}`;
      assert.equal(canWaiveFee(state, deputy.role, b, day), true, label);
      assert.equal(canWaiveFee(state, employee.role, b, day), true, label);
      // والخادم يقبله من النائب نفسه (الدالة نفسها)، ومن الموظف كذلك.
      const after = run(state, deputy, "booking.fee.waive", { reason: "ظرف" }, id, new Date().toISOString());
      assert.equal(after.bookings.find((x) => x.id === id)!.feeWaiver?.byName, "خالد النائب", label);
      assert.ok(run(state, employee, "booking.fee.waive", { reason: "ظرف" }, id, new Date().toISOString()).bookings.find((x) => x.id === id)!.feeWaiver, label);
    }
  }
  assert.equal(ar.waiveFeeButton, "إلغاء الرسوم");
  // بطاقة الحجز تعرض الزر بـcanWaiveFee وصفة العضو (النائب صفته admin)، والجدول والطلبات يمرران الصفة.
  assert.match(services, /const waivable = !shown && !waived && canWaiveFee\(state, role, b, today\);/);
  assert.match(services, /\{waivable && <button type="button" className="button outline svc-small" onClick=\{\(\) => open\("waive"\)\}>\{message\("waiveFeeButton"\)\}<\/button>\}/);
  assert.match(readFileSync("src/booking-confirm.tsx", "utf8"), /\(role === "admin" \|\| role === "employee"\) && b\.status === "no_show"/);
});
