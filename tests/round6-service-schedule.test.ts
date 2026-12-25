// إسطبلي (الجولة السادسة، العطل 41، D-012 وD-131): خدمة «حسب الجدول تلقائيًا» تُضاف من بطاقة الخيل تأخذ جدولها كالموافقة على الطلب، فتُحتسب من أول
// موعد قادم ولا تُحتسب مواعيد مضت. واشتراك حُفظ قبل ذلك بلا جدول لا يتغير وحده.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { chargeMode, firstServiceDay, missingSchedule, recordDueServices } from "../functions/src/service-schedule";
import { serviceRevenue } from "../functions/src/services";
import { horseAccount } from "../functions/src/accounts";
import { ServiceScheduleField, ServiceScheduleNote } from "../src/service-start-ui";

// 23/12/2026 أربعاء، 12:00 بتوقيت الرياض. الجدول: الأربعاء والجمعة 09:00، فموعد اليوم مضى وأول موعد الجمعة 25/12.
const DAY = "2026-12-23", NOW = DAY + "T09:00:00Z", H = "horse_one", plan = { mode: "auto" as const, days: [3, 5], time: "09:00" };
mock.timers.enable({ apis: ["Date"], now: new Date(NOW) });
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" }, staff: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const text = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/[⁦-⁩‎‏]/g, "").replace(/\s+/g, " ");
let seq = 0;
const run = (s: State, a: Actor, action: string, data: any, id?: string, at = NOW) => applyCommand(s, a, { action, ...(id ? { id } : {}), requestId: "r6s_" + String(++seq).padStart(5, "0"), data }, at);
const horse = (s: State) => s.horses.find((h) => h.id === H)!, entry = (s: State) => horse(s).services[0];
function stable(schedule: any = plan, billing = "per_use"): State {
  let s: State = { ...emptyState(), owners: [{ id: "o", displayName: "فهد" }] as any };
  s = applyCommand(s, admin, { action: "horse.save", requestId: H, data: { name: "برق", ownerId: "o", status: "boarding", entryDate: "2026-12-01", dueDate: "2026-12-01",
    boardingFee: 0, billingPolicy: "per_day", paymentTiming: "start", feeding: [] } }, "2026-12-01T06:00:00Z");
  return run(s, admin, "service.save", { kind: "horse", name: "سباحة", billing, unit: "session", price: 60, schedule });
}
const save = (s: State, extra: any = {}, a = admin, at = NOW) => run(s, a, "horse.services.save", { services: [{ serviceId: s.services[0].id, price: 60, ...extra }] }, H, at);
const days = (s: State) => (horse(s).serviceCharges || []).map((c: any) => [c.scheduledFor, c.amount]);
const later = (s: State, at: string) => { const next = structuredClone(s); recordDueServices(next, at); return next; };

test("41: الإضافة من بطاقة الخيل (مالك الإسطبل والموظف) تحفظ الجدول، وتُحتسب من الجمعة 25/12 لا من موعد اليوم الذي مضى", () => {
  for (const actor of [admin, staff]) {
    const s = save(stable(), {}, actor);
    assert.deepEqual(entry(s).schedule, plan);
    assert.equal(chargeMode(entry(s)), "schedule");
    assert.deepEqual(days(later(s, "2026-12-24T20:00:00Z")), []);
    const end = later(s, "2026-12-31T20:00:00Z");
    // باليد: الجمعة 25/12 والأربعاء 30/12 = 2 × 60 = 120.00.
    assert.deepEqual(days(end), [["2026-12-25", 60], ["2026-12-30", 60]]);
    assert.equal(serviceRevenue(horse(end), "2026-12"), 120);
  }
});
test("41: مطابقة ثلاثة أشهر: عدد المواعيد × السعر = كشف المالك بالهللة", () => {
  const s = later(save(stable()), "2027-02-28T20:00:00Z");
  // ديسمبر: 25 و30. يناير 2027: الجمعة 1 و8 و15 و22 و29، والأربعاء 6 و13 و20 و27 = 9. فبراير: الأربعاء 3 و10 و17 و24، والجمعة 5 و12 و19 و26 = 8.
  for (const [month, count] of [["2026-12", 2], ["2027-01", 9], ["2027-02", 8]] as const) assert.equal(serviceRevenue(horse(s), month), count * 60, month);
  assert.equal(horseAccount(s, horse(s), "2027-02-28").charged, 19 * 60);
});
test("41: الخدمة الشهرية المجدولة تتابع مواعيدها من تاريخ بدئها، والرسوم شهرية كما هي", () => {
  const s = save(stable(plan, "monthly"), { price: 620, startDate: "2026-12-28" });
  assert.equal(entry(s).nextServiceDay, "2026-12-28");
  const end = later(s, "2026-12-31T20:00:00Z");
  assert.deepEqual(days(end), [["2026-12-30", 0]]);
  // 620 × 4 ÷ 31 = 80.00.
  assert.equal(serviceRevenue(horse(end), "2026-12"), 80);
});
test("41: خدمة أُزيلت ثم أُعيدت تأخذ جدولها من جديد، وتعديل السعر وحده لا يغيّر جدول اشتراك قائم ولو تغيّر جدول الدليل", () => {
  let s = save(stable());
  s = run(s, admin, "horse.services.save", { services: [] }, H);
  assert.equal(entry(s).schedule, undefined);
  s = save(s);
  assert.deepEqual(entry(s).schedule, plan);
  const { id } = s.services[0];
  s = run(s, admin, "service.save", { ...s.services[0], schedule: { ...plan, days: [0] } }, id);
  s = save(s, { price: 75 });
  assert.deepEqual([entry(s).schedule, entry(s).nextServiceDay], [plan, "2026-12-24"], "ما اتُّفق عليه يبقى");
});
test("41: اشتراك حُفظ قبل الإصلاح بلا جدول: لا يُحتسب وحده، ويُطبَّق عليه الجدول باختيار صريح من أول موعد قادم بلا أثر رجعي", () => {
  const old = save(stable());
  for (const key of ["schedule", "nextServiceDay"]) delete entry(old)[key];
  assert.ok(missingSchedule(entry(old), old.services[0]));
  assert.equal(missingSchedule(entry(save(stable())), old.services[0]), false);
  assert.deepEqual(days(later(old, "2026-12-31T20:00:00Z")), []);
  assert.equal(entry(save(old)).schedule, undefined, "حفظ تعديل آخر لا يشغّل الاحتساب بلا علم");
  const at = "2026-12-30T12:00:00Z", fixed = save(old, { applySchedule: true }, staff, at);
  assert.deepEqual(days(fixed), [], "لا مواعيد فاتت");
  assert.deepEqual(days(later(fixed, "2027-01-01T20:00:00Z")), [["2027-01-01", 60]]);
  // خدمة بلا جدول في الدليل: لا شيء يُطبَّق.
  const plain = save(stable(null), { applySchedule: true });
  assert.equal(entry(plain).schedule, undefined);
});
test("41: خدمة أُوقفت من الدليل ثم أُعيدت: اشتراك الخيل يحتاج تطبيق الجدول، ولا تُحتسب أيام الإيقاف", () => {
  let s = save(stable());
  const { id } = s.services[0];
  s = run(s, admin, "service.save", { ...s.services[0], active: false }, id);
  s = run(s, admin, "service.save", { ...s.services[0], active: true }, id, "2026-12-29T09:00:00Z");
  assert.ok(missingSchedule(entry(s), s.services[0]));
  s = save(s, { applySchedule: true }, admin, "2026-12-29T09:00:00Z");
  assert.deepEqual(days(later(s, "2026-12-31T20:00:00Z")), [["2026-12-30", 60]]);
});
test("41: عرض الإيواء بخدمة مجدولة: الخيل يدخل بجدولها، وأول موعد بعد القبول", () => {
  let s = stable(); const svc = s.services[0];
  s = run(s, admin, "service.save", { ...svc, inRegistration: true }, svc.id);
  s.registrationRequests = [{ id: "req_one", requestType: "boarding", status: "pending", ownerId: "o", ownerName: "فهد", horseName: "سهم", createdAt: NOW }] as any;
  s = run(s, admin, "request.review", { status: "awaiting_owner_approval", boardingFee: 1000, services: [{ serviceId: svc.id, price: 60, times: 8 }] }, "req_one");
  s = run(s, { uid: "o", role: "owner", displayName: "فهد" }, "request.accept", { expectedOffer: 1, expectedDay: DAY }, "req_one");
  const joined = s.horses.find((h) => h.name === "سهم")!;
  assert.deepEqual([joined.services[0].schedule, joined.services[0].nextServiceDay], [plan, "2026-12-24"]);
});
test("41: الشاشة: أول موعد قبل الحفظ، والاشتراك بلا جدول يظهر لفريق الإسطبل لا لمالك الخيل", () => {
  assert.equal(firstServiceDay(plan, NOW), "2026-12-25");
  assert.equal(firstServiceDay(plan, DAY + "T05:00:00Z"), DAY, "قبل موعد اليوم");
  assert.equal(firstServiceDay(plan, NOW, "2026-12-28"), "2026-12-30");
  const old = save(stable()); delete entry(old).schedule;
  const html = (node: any) => text(renderToStaticMarkup(node));
  assert.match(html(createElement(ServiceScheduleNote, { entry: entry(old), service: old.services[0] })), /بلا جدول على هذا الخيل/);
  assert.equal(html(createElement(ServiceScheduleNote, { entry: entry(save(stable())), service: old.services[0] })), "");
  const field = (e?: any) => html(createElement(ServiceScheduleField, { service: old.services[0], entry: e, now: NOW, start: "", checked: false, onChange: () => {} }));
  assert.match(field(), /الأربعاء، الجمعة · 09:00 .*أول موعد: 25\/12\/2026 · 09:00/);
  assert.match(field(entry(old)), /تطبيق جدول الخدمة على هذا الخيل/);
  assert.equal(field(entry(save(stable()))), "");
  assert.match(readFileSync("src/services-ui.tsx", "utf8"), /\{staffView && <ServiceScheduleNote/, "لفريق الإسطبل وحده");
});
