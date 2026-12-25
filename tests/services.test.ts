// إسطبلي (الجولة ٢٥): الشهر «مقفل» لا «مغلق» حسب القاموس.
// إسطبلي: تطابق الفحوص تسمية مالك الإسطبل في التطبيق.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, visibleState, type Actor, type State } from "../functions/src/domain";
import { horseAccount, accountRevision } from "../functions/src/accounts";
import { horseFinance, financialSummary } from "../functions/src/finance";
import {
  generateSlots, bookingFee, bookingPolicy, policyText, visitorBalance, slotDocId, serviceRevenue,
} from "../functions/src/services";

// Isolated fixtures only: no production receipts, members or bookings.
const NOW = "2026-11-09T11:00:00Z"; // 14:00 Riyadh, Monday
const TODAY = "2026-11-09";
const admin: Actor = { uid: "admin", role: "admin", displayName: "المدير" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const owner: Actor = { uid: "owner_user", role: "owner", displayName: "مالك", ownerRecordId: "o1" };
const visitor: Actor = { uid: "visitor_1", role: "visitor", displayName: "سارة" };
const visitor2: Actor = { uid: "visitor_2", role: "visitor", displayName: "خالد" };
let seq = 0;
const rid = (p = "req") => `${p}_${String(++seq).padStart(4, "0")}`;
// إسطبلي: الحجز يرسل نص السياسة التي وافق عليها صاحبه (كما تفعل الواجهة)، فيرفض الخادم إن تغيّرت.
const withPolicy = (s: State, a: Actor, action: string, data: Record<string, any>) => {
  if (action !== "booking.create" || "expectedPolicy" in data) return data;
  const svc = (s.services || []).find((x) => x.id === data.serviceId);
  if (!svc) return data;
  const who = a.role === "visitor" || data.who === "visitor" ? "visitor" : "owner";
  return { ...data, expectedPolicy: bookingPolicy(svc, Number(data.expectedPrice || 0), who).text };
};
const run = (s: State, a: Actor, action: string, data: Record<string, any> = {}, id?: string, now = NOW) =>
  applyCommand(s, a, { action, requestId: rid(), data: withPolicy(s, a, action, data), id }, now);

function base(): State {
  const s = emptyState();
  s.owners = [{ id: "o1", displayName: "مالك" }];
  s.horses = [{
    id: "h1", name: "نجمة", ownerId: "o1", ownerName: "مالك", status: "boarding",
    entryDate: "2026-09-01", dueDate: "2026-09-01", paymentTiming: "start", boardingFee: 1500, feeding: [],
  }];
  return s;
}
const ride = {
  kind: "booking", name: "ركوب الخيل", description: "جلسة ركوب", visitorPrice: 150, ownerPrice: 0, ownerFree: true,
  duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "16:00", to: "19:00", capacity: 2,
  policy: { freeHours: 12, noShow: "full", percent: 0 },
};
function catalogue(s = base()) {
  s = run(s, admin, "service.save", { price: 1400, description: "الإقامة" }, "boarding");
  s = run(s, admin, "service.save", { kind: "horse", name: "التمشية الآلية (Walker)", billing: "per_use", unit: "session", price: 300, inRegistration: true }, "walker");
  s = run(s, admin, "service.save", { kind: "horse", name: "المسبح", billing: "monthly", price: 400, inRegistration: true }, "pool");
  s = run(s, admin, "service.save", ride, "ride");
  s = run(s, admin, "service.save", { ...ride, name: "حصص تدريبية", ownerFree: false, ownerPrice: 80, policy: { freeHours: 6, noShow: "percent", percent: 50 } }, "lesson");
  return s;
}
const book = (s: State, a: Actor, data: Record<string, any>, now = NOW) =>
  run(s, a, "booking.create", { serviceId: "ride", date: TODAY, time: "17:00", acceptPolicy: true, expectedPrice: 150, ...data }, undefined, now);

/* ---------------- Stage 1 ---------------- */

// إسطبلي: احتساب الخدمة شهري أو بالمرة مستقل عن استلام الدفعة.
test("catalogue: boarding is the first, fixed service; the other horse services keep their billing", () => {
  const s = catalogue();
  const boarding = s.services.find((x) => x.id === "boarding")!;
  assert.equal(boarding.name, "الإيواء");
  assert.equal(boarding.billing, "monthly");
  assert.equal(boarding.inRegistration, true);
  assert.equal(boarding.price, 1400);
  // The default price never changes an existing horse's boarding fee.
  assert.equal(s.horses[0].boardingFee, 1500);
  assert.throws(() => run(s, admin, "service.save", { name: "المسبح", kind: "horse", billing: "monthly", price: 1 }), /بنفس الاسم/);
  assert.throws(() => run(s, admin, "service.save", { kind: "horse", name: "المسبح", billing: "per_use", price: 400, unit: "session" }, "pool"), /احتساب الخدمة/);
  // D-128 (P-021): كان الموظف يُرفض؛ صار يضيف الخدمة ويعدّلها.
  assert.equal(run(s, employee, "service.save", { kind: "horse", name: "الحذوة", billing: "per_use", price: 250, unit: "time" }).services.at(-1)!.price, 250);
  assert.throws(() => run(s, owner, "service.save", { kind: "horse", name: "الحذوة", billing: "per_use", price: 250, unit: "time" }), /للإدارة/);
});

test("a horse without services keeps exactly the same account and revenue", () => {
  const plain = base();
  const withCatalogue = catalogue(plain);
  const before = horseAccount(plain, plain.horses[0], TODAY);
  const after = horseAccount(withCatalogue, withCatalogue.horses[0], TODAY);
  assert.deepEqual(after, before);
  assert.equal(horseFinance(withCatalogue, withCatalogue.horses[0], "2026-11").revenue, 1500);
  assert.equal(horseFinance(withCatalogue, withCatalogue.horses[0], "2026-11").serviceExpected, 0);
});

test("monthly service joins the horse account from its month with partial payment, credit and arrears", () => {
  let s = catalogue();
  s = run(s, admin, "horse.services.save", { services: [{ serviceId: "pool", price: 350 }] }, "h1");
  let a = horseAccount(s, s.horses[0], TODAY);
  // إسطبلي (D-124): الخدمة بدأت اليوم (9 نوفمبر) فلا تُستحق قبله (كان 1 نوفمبر، فتظهر متأخرة يوم إضافتها). و«الشهر كاملًا» يبقى 350.
  const pool = a.items.filter((x) => x.kind === "service");
  assert.deepEqual(pool.map((x) => [x.id, x.amount, x.dueDate]), [["service_pool_2026-11", 350, TODAY]]);
  assert.equal(a.outstanding, 1500 * 3 + 350);
  // Partial payment settles the oldest items first; the November service waits behind earlier months.
  s = run(s, admin, "income.pay", { paymentType: "partial", paidAt: TODAY, amount: 3200, method: "cash", periods: [], expectedRevision: accountRevision(s, s.horses[0]) }, "h1");
  a = horseAccount(s, s.horses[0], TODAY);
  assert.deepEqual(a.items.map((x) => [x.id, x.remaining]), [
    ["boarding_2026-09-01", 0], ["boarding_2026-10-01", 0], ["boarding_2026-11-01", 1300], ["service_pool_2026-11", 350],
  ]);
  // An advance payment covers the next month's service too, without new cash.
  s = run(s, admin, "income.pay", { paymentType: "partial", paidAt: TODAY, amount: 1650 + 1850, method: "cash", periods: [], expectedRevision: accountRevision(s, s.horses[0]) }, "h1");
  a = horseAccount(s, s.horses[0], TODAY);
  assert.equal(a.outstanding, 0);
  assert.equal(a.credit, 1850);
  const dec = horseAccount(s, s.horses[0], "2026-12-02");
  assert.equal(dec.items.find((x) => x.id === "service_pool_2026-12")?.remaining, 0);
  assert.equal(dec.outstanding, 0);
  // Arrears: unpaid January service counts as arrears in February.
  const feb = horseAccount(s, s.horses[0], "2027-02-10");
  assert.equal(feb.items.find((x) => x.id === "service_pool_2027-01")?.remaining, 350);
  assert.equal(feb.arrears, 1850);
  assert.equal(horseFinance(s, s.horses[0], "2026-11").serviceExpected, 350);
  assert.equal(horseFinance(s, s.horses[0], "2026-11").revenue, 1850);
  assert.equal(financialSummary(s, "2026-11").services, 350);
});

test("price change and stop apply from the current month only", () => {
  let s = catalogue();
  s = run(s, admin, "horse.services.save", { services: [{ serviceId: "pool", price: 350 }] }, "h1");
  s = run(s, admin, "horse.services.save", { services: [{ serviceId: "pool", price: 500 }] }, "h1", "2026-12-05T10:00:00Z");
  s = run(s, admin, "horse.services.save", { services: [] }, "h1", "2027-01-03T10:00:00Z");
  const a = horseAccount(s, s.horses[0], "2027-02-10");
  assert.deepEqual(a.items.filter((x) => x.kind === "service").map((x) => [x.id, x.amount]), [
    // إسطبلي (T-123، ٢٢ ديسمبر): أُوقفت 3 يناير بعد يومي خدمة، و«الشهر كاملًا» يبقي شهر الإيقاف. كان يناير يسقط كله، وهو ما غيّره القرار.
    ["service_pool_2026-11", 350], ["service_pool_2026-12", 500], ["service_pool_2027-01", 500],
  ]);
});

test("per-use service: recorded by staff on the horse account, with price, date and period checks", () => {
  let s = catalogue();
  s = run(s, admin, "horse.services.save", { services: [{ serviceId: "walker", price: 250 }] }, "h1");
  s = run(s, employee, "service.record", { horseId: "h1", serviceId: "walker", quantity: 2, date: "2026-11-03", expectedUnitPrice: 250 });
  const charge = s.horses[0].serviceCharges[0];
  assert.equal(charge.amount, 500);
  assert.equal(charge.unitPrice, 250);
  let a = horseAccount(s, s.horses[0], TODAY);
  const item = a.items.find((x) => x.id === "service_charge_" + charge.id)!;
  assert.equal(item.name, "التمشية الآلية (Walker) (جلستان)");
  assert.equal(item.dueDate, "2026-12-01"); // paid in advance: due with next cycle
  assert.equal(serviceRevenue(s.horses[0], "2026-11"), 500);
  assert.throws(() => run(s, employee, "service.record", { horseId: "h1", serviceId: "walker", quantity: 1, date: TODAY, expectedUnitPrice: 300 }), /تغيّر سعر/);
  assert.throws(() => run(s, employee, "service.record", { horseId: "h1", serviceId: "walker", quantity: 1, date: "2026-11-20", expectedUnitPrice: 250 }), /مستقبلي/);
  // إسطبلي: «بالمرة» تُقرأ «أبدًا» بالعامية، فصارت «حسب عدد المرات» (قرار أمجد).
  assert.throws(() => run(s, employee, "service.record", { horseId: "h1", serviceId: "pool", quantity: 1, date: TODAY, expectedUnitPrice: 400 }), /حسب عدد المرات/);
  assert.throws(() => run(s, owner, "service.record", { horseId: "h1", serviceId: "walker", quantity: 1, date: TODAY, expectedUnitPrice: 250 }), /للإدارة/);
  // Paid then cancelled: the money becomes advance credit, nothing is lost.
  s = run(s, admin, "income.pay", { paymentType: "partial", paidAt: TODAY, amount: 4500, method: "cash", periods: [], expectedRevision: accountRevision(s, s.horses[0]) }, "h1");
  s = run(s, admin, "income.pay", { paymentType: "partial", paidAt: TODAY, amount: 500, method: "cash", periods: [], expectedRevision: accountRevision(s, s.horses[0]) }, "h1");
  assert.equal(horseAccount(s, s.horses[0], TODAY).outstanding, 0);
  s = run(s, admin, "service.record.cancel", { chargeId: charge.id, reason: "سجلت بالخطأ" }, "h1");
  a = horseAccount(s, s.horses[0], TODAY);
  assert.equal(a.items.some((x) => x.id === "service_charge_" + charge.id), false);
  assert.equal(a.credit, 500);
  assert.equal(serviceRevenue(s.horses[0], "2026-11"), 0);
});

test("closed months keep their saved figures; services can only be dated in an open month", () => {
  let s = catalogue();
  s = run(s, admin, "horse.services.save", { services: [{ serviceId: "walker", price: 300 }] }, "h1", "2026-10-10T10:00:00Z");
  s = run(s, employee, "service.record", { horseId: "h1", serviceId: "walker", quantity: 1, date: "2026-10-10", expectedUnitPrice: 300 }, undefined, "2026-10-10T10:00:00Z");
  const octoberOpen = financialSummary(s, "2026-10");
  assert.equal(octoberOpen.services, 300);
  // The first financial action in November closes October with its saved figures.
  s = run(s, employee, "service.record", { horseId: "h1", serviceId: "walker", quantity: 1, date: "2026-11-02", expectedUnitPrice: 300 });
  const closed = s.financialPeriods.find((p) => p.id === "2026-10")!;
  assert.equal(closed.closed, true);
  assert.equal(closed.summary.services, 300);
  assert.throws(() => run(s, employee, "service.record", { horseId: "h1", serviceId: "walker", quantity: 1, date: "2026-10-20", expectedUnitPrice: 300 }), /مقفل/);
  const octoberCharge = s.horses[0].serviceCharges[0];
  assert.throws(() => run(s, admin, "service.record.cancel", { chargeId: octoberCharge.id, reason: "تصحيح" }, "h1"), /مقفل/);
  // Later price changes and records never move October.
  s = run(s, admin, "horse.services.save", { services: [{ serviceId: "walker", price: 900 }] }, "h1");
  s = run(s, employee, "service.record", { horseId: "h1", serviceId: "walker", quantity: 3, date: TODAY, expectedUnitPrice: 900 });
  assert.deepEqual(financialSummary(s, "2026-10"), closed.summary);
  assert.equal(financialSummary(s, "2026-11").services, 300 + 2700);
});

test("registration request: owner picks services, manager prices them, approval starts the subscriptions", () => {
  let s = catalogue();
  s = run(s, owner, "request.create", { horseName: "شاهين", age: "5", requestType: "boarding", services: ["walker", "pool"] });
  const r = s.registrationRequests[0];
  assert.deepEqual(r.services.map((x: any) => [x.serviceId, x.price]), [["walker", 300], ["pool", 400]]);
  assert.throws(() => run(s, owner, "request.create", { horseName: "x", age: "1", requestType: "boarding", services: ["ride"] }), /غير متاحة/);
  s = run(s, admin, "request.review", { status: "awaiting_owner_approval", boardingFee: 1300, services: [{ serviceId: "walker", price: 280 }, { serviceId: "pool", price: 350 }] }, r.id);
  s = run(s, owner, "request.accept", { expectedOffer: 1, expectedDay: TODAY }, r.id);
  const h = s.horses.find((x) => x.id === "request_" + r.id)!;
  assert.equal(h.boardingFee, 1300);
  assert.deepEqual(h.services.map((x: any) => [x.serviceId, x.billing, x.history[0].price]), [["walker", "per_use", 280], ["pool", "monthly", 350]]);
  const a = horseAccount(s, h, TODAY);
  assert.ok(a.items.some((x) => x.id === "service_pool_2026-11" && x.amount === 350));
});

/* ---------------- Stage 2 ---------------- */

test("slots are generated from hours, session length and break", () => {
  assert.deepEqual(generateSlots({ from: "16:00", to: "20:00", duration: 60, breakMinutes: 0 }), ["16:00", "17:00", "18:00", "19:00"]);
  assert.deepEqual(generateSlots({ from: "16:00", to: "20:00", duration: 90, breakMinutes: 15 }), ["16:00", "17:45"]);
  assert.deepEqual(generateSlots({ from: "16:00", to: "17:00", duration: 30, breakMinutes: 10 }), ["16:00"]);
  assert.throws(() => run(emptyState(), admin, "service.save", { ...ride, from: "16:00", to: "16:20", duration: 30 }), /أقصر/);
  assert.throws(() => run(emptyState(), admin, "service.save", { ...ride, duration: 45 }), /مدة الجلسة/);
  assert.throws(() => run(emptyState(), admin, "service.save", { ...ride, days: [] }), /أيام العمل/);
});

test("capacity is shared by owners and visitors and never overbooked", () => {
  let s = catalogue();
  s = book(s, visitor, {});
  // إسطبلي (الجولة ٣٢، C-39، الصف 177): مالك الخيل لا ينشئ حجزًا؛ حجز خيله تنشئه الإدارة مؤكدًا مباشرة. كان: owner.
  s = book(s, employee, { horseId: "h1", expectedPrice: 0 });
  assert.equal(s.bookingSlots.find((x) => x.id === slotDocId("ride", TODAY))!.counts["17:00"], 2);
  assert.throws(() => book(s, visitor2, {}), /اكتمل/);
  assert.throws(() => book(s, admin, { who: "visitor", visitorName: "زائر", visitorPhone: "0500000000" }), /اكتمل/);
  // A rejection frees the place.
  const pending = s.bookings.find((b) => b.who === "visitor")!;
  s = run(s, admin, "booking.review", { decision: "reject" }, pending.id);
  s = book(s, visitor2, {});
  assert.equal(s.bookingSlots[0].counts["17:00"], 2);
});

test("bookings are checked against the schedule, the price and the accepted policy", () => {
  const s = catalogue();
  assert.throws(() => book(s, visitor, { time: "17:30" }), /غير متاح/);
  assert.throws(() => book(s, visitor, { time: "13:00" }), /غير متاح/);
  assert.throws(() => book(s, visitor, { time: "16:00" }, "2026-11-09T13:30:00Z"), /انتهى/);
  assert.throws(() => book(s, visitor, { acceptPolicy: false }), /سياسة/);
  assert.throws(() => book(s, visitor, { expectedPrice: 100 }), /تغيّر سعر/);
  assert.throws(() => book(s, visitor, { date: "2026-12-30" }), /خلال/);
  const closedDays = run(s, admin, "service.save", { ...ride, days: [5, 6] }, "ride");
  assert.throws(() => book(closedDays, visitor, {}), /لا يوجد عمل/);
  let ok = book(s, visitor, {});
  assert.throws(() => book(ok, visitor, {}), /لديك حجز/);
  // إسطبلي (الجولة ٣٢، C-39، الصف 177): مالك الخيل لا ينشئ حجزًا؛ حجز خيله تنشئه الإدارة مؤكدًا مباشرة. كان: owner يُرفض لخيل غيره (وصار يُرفض لأي خيل).
  assert.throws(() => book(ok, owner, { horseId: "h_other", expectedPrice: 0 }), /ينسّق مالك الخيل مواعيده/);
  assert.throws(() => book(ok, employee, { horseId: "h_other", expectedPrice: 0 }), /السجل غير موجود/);
  // The policy is saved with the booking; a later change does not alter it.
  ok = run(ok, admin, "service.save", { ...ride, policy: { freeHours: 2, noShow: "none", percent: 0 } }, "ride");
  const b = ok.bookings[0];
  assert.deepEqual([b.policy.freeHours, b.policy.noShow], [12, "full"]);
  assert.equal(b.policy.text, policyText({ freeHours: 12, noShow: "full" }));
  assert.equal(b.status, "pending");
});

test("visitor late cancellation and no-show fees block new bookings until paid", () => {
  let s = catalogue();
  // Booked for tomorrow 17:00 (27 hours ahead): a free cancellation.
  s = book(s, visitor, { date: "2026-11-10" });
  let b = s.bookings[0];
  s = run(s, admin, "booking.review", { decision: "confirm" }, b.id);
  s = run(s, visitor, "booking.cancel", { expectedFee: 0 }, b.id);
  assert.equal(s.bookings[0].status, "cancelled");
  // Booked and confirmed, then cancelled 3 hours before: a late cancellation with the full fee.
  s = book(s, visitor, {});
  b = s.bookings[1];
  s = run(s, admin, "booking.review", { decision: "confirm" }, b.id);
  assert.throws(() => run(s, visitor, "booking.cancel", { expectedFee: 0 }, b.id), /رسوم الإلغاء/);
  assert.throws(() => run(s, visitor2, "booking.cancel", { expectedFee: 150 }, b.id), /حجوزاتك فقط/);
  s = run(s, visitor, "booking.cancel", { expectedFee: 150 }, b.id);
  assert.equal(s.bookings[1].status, "late_cancelled");
  assert.equal(s.bookingSlots.find((x) => x.date === TODAY)!.counts["17:00"], 0);
  let acc = visitorBalance(s.visitorAccounts.find((x) => x.id === visitor.uid));
  assert.deepEqual([acc.balance, acc.unpaidFees, acc.blocked], [150, 150, true]);
  assert.throws(() => book(s, visitor, { time: "18:00" }), /غير مسددة/);
  // Staff cannot bypass the rule either.
  assert.throws(() => book(s, admin, { who: "visitor", visitorId: visitor.uid, time: "18:00" }), /غير مسددة/);
  assert.throws(() => run(s, admin, "visitor.payment", { amount: 200, method: "cash" }, visitor.uid), /يتجاوز/);
  s = run(s, admin, "visitor.payment", { amount: 100, method: "transfer" }, visitor.uid);
  assert.throws(() => book(s, visitor, { time: "18:00" }), /50/);
  s = run(s, admin, "visitor.payment", { amount: 50, method: "cash" }, visitor.uid);
  acc = visitorBalance(s.visitorAccounts.find((x) => x.id === visitor.uid));
  assert.deepEqual([acc.balance, acc.blocked], [0, false]);
  s = book(s, visitor, { time: "18:00" });
  b = s.bookings[2];
  s = run(s, admin, "booking.review", { decision: "confirm" }, b.id);
  // No-show at 18:00 is recorded after the session.
  s = run(s, admin, "booking.attendance", { attended: false }, b.id, "2026-11-09T16:30:00Z");
  assert.equal(s.bookings[2].status, "no_show");
  acc = visitorBalance(s.visitorAccounts.find((x) => x.id === visitor.uid));
  assert.deepEqual([acc.balance, acc.blocked], [150, true]);
  // Visitor money never touches horse accounts.
  assert.equal(horseAccount(s, s.horses[0], TODAY).outstanding, 4500);
});

test("attended visitor session is charged but does not block booking", () => {
  let s = catalogue();
  s = book(s, admin, { who: "visitor", visitorName: "زائر هاتفي", visitorPhone: "0551234567" });
  const b = s.bookings[0];
  assert.equal(b.status, "confirmed");
  // إسطبلي: صيغة واحدة للجوال السعودي (05… و+966… حساب واحد).
  assert.equal(b.visitorId, "guest_966551234567");
  s = run(s, employee, "booking.attendance", { attended: true }, b.id, "2026-11-09T15:00:00Z");
  const acc = visitorBalance(s.visitorAccounts[0]);
  assert.deepEqual([acc.balance, acc.unpaidFees, acc.blocked], [150, 0, false]);
  assert.throws(() => run(s, employee, "booking.attendance", { attended: true }, b.id), /المؤكدة/);
});

test("owner bookings: free ones never charge, paid ones go to the horse account by the saved policy", () => {
  let s = catalogue();
  // Free for owners: no fee even on no-show or late cancellation.
  // إسطبلي (الجولة ٣٢، C-39، الصف 177): مالك الخيل لا ينشئ حجزًا؛ حجز خيله تنشئه الإدارة مؤكدًا مباشرة. كان: owner ثم يُؤكَّد.
  s = book(s, employee, { horseId: "h1", expectedPrice: 0 });
  let b = s.bookings[0];
  assert.equal(b.policy.noShow, "none");
  s = run(s, admin, "booking.attendance", { attended: false }, b.id, "2026-11-09T15:30:00Z");
  assert.equal(s.bookings[0].charged, 0);
  assert.equal((s.horses[0].serviceCharges || []).length, 0);
  // Paid for owners (80, 50% no-show): attended charges 80, no-show charges 40, on the horse.
  s = run(s, employee, "booking.create", { serviceId: "lesson", date: TODAY, time: "18:00", acceptPolicy: true, expectedPrice: 80, horseId: "h1" });
  b = s.bookings[1];
  s = run(s, admin, "booking.attendance", { attended: true }, b.id, "2026-11-09T16:10:00Z");
  s = run(s, employee, "booking.create", { serviceId: "lesson", date: "2026-11-10", time: "16:00", acceptPolicy: true, expectedPrice: 80, horseId: "h1" });
  b = s.bookings[2];
  assert.equal(bookingFee(b), 40);
  s = run(s, admin, "booking.attendance", { attended: false }, b.id, "2026-11-10T14:00:00Z");
  const charges = s.horses[0].serviceCharges.map((c: any) => [c.name, c.amount, c.date]);
  assert.deepEqual(charges, [["حصص تدريبية", 80, TODAY], ["رسوم عدم حضور: حصص تدريبية", 40, "2026-11-10"]]);
  assert.equal(serviceRevenue(s.horses[0], "2026-11"), 120);
  const a = horseAccount(s, s.horses[0], "2026-11-10");
  assert.equal(a.items.filter((x) => x.kind === "service").reduce((n, x) => n + x.amount, 0), 120);
  // Owners cannot book with another owner's horse or cancel someone else's booking.
  const other: Actor = { uid: "u2", role: "owner", displayName: "آخر", ownerRecordId: "o2" };
  // إسطبلي (الجولة ٣٢، C-39، الصف 177): مالك الخيل لا ينشئ حجزًا؛ حجز خيله تنشئه الإدارة مؤكدًا مباشرة. كان: owner يُرفض بخيل غيره (/خيولك/).
  assert.throws(() => book(s, other, { horseId: "h1", expectedPrice: 0 }), /ينسّق مالك الخيل مواعيده/);
});

test("stable cancellation never carries a fee; visitors cannot run staff commands", () => {
  let s = catalogue();
  s = book(s, visitor, {});
  const b = s.bookings[0];
  s = run(s, admin, "booking.review", { decision: "confirm" }, b.id);
  s = run(s, admin, "booking.cancel", { expectedFee: 0, reason: "ظرف طارئ" }, b.id);
  assert.equal(s.bookings[0].status, "cancelled");
  assert.equal(visitorBalance(s.visitorAccounts[0]).balance, 0);
  assert.throws(() => run(s, visitor, "booking.review", { decision: "confirm" }, b.id), /للإدارة/);
  assert.throws(() => run(s, visitor, "visitor.payment", { amount: 1, method: "cash" }, visitor.uid), /للإدارة/);
  // إسطبلي (المرحلة ٣): الزائر صار يطلب إيواء خيله بنموذج التسجيل نفسه (كان مرفوضاً)؛ وبقية عمليات الإدارة ما زالت مرفوضة له.
  assert.equal(run(s, visitor, "request.create", { horseName: "x", age: "1", requestType: "boarding" }).registrationRequests.at(-1)!.ownerId, visitor.uid);
  assert.throws(() => run(s, visitor, "owner.save", { displayName: "x", phoneNumber: "1" }), /للإدارة/);
  assert.throws(() => run(s, visitor, "request.review", { status: "rejected" }, "missing"), /للإدارة/);
});

test("each booker sees only their own bookings and account", () => {
  let s = catalogue();
  s = book(s, visitor, {});
  s = book(s, visitor2, { time: "18:00" });
  // إسطبلي (الجولة ٣٢، C-39، الصف 177): مالك الخيل لا ينشئ حجزًا؛ حجز خيله تنشئه الإدارة مؤكدًا مباشرة. كان: owner.
  s = book(s, employee, { horseId: "h1", expectedPrice: 0, time: "16:00" });
  const v = visibleState(s, visitor);
  assert.deepEqual(v.bookings.map((b) => b.visitorId), [visitor.uid]);
  assert.deepEqual(v.visitorAccounts.map((x) => x.id), [visitor.uid]);
  assert.equal(v.horses.length, 0);
  assert.ok(v.services.every((x) => x.kind === "booking"));
  const o = visibleState(s, owner);
  assert.deepEqual(o.bookings.map((b) => b.who), ["owner"]);
  assert.equal(o.visitorAccounts.length, 0);
  assert.equal(o.bookingSlots.length, 1);
});

test("طرق تحصيل الزائر الأربع تحفظ الاسم الداخلي والمبلغ المدخل بالهللة",()=>{
 for(const method of ["cash","transfer","card","other"]){
   let s=base();
   s.visitorAccounts=[{id:"v",visitorId:"v",charges:[{id:"charge",kind:"session",amount:150}],payments:[]}];
   s=run(s,admin,"visitor.payment",{method,amount:125.50},"v");
   assert.equal(s.visitorAccounts[0].payments[0].amount,125.50);
   assert.equal(s.visitorAccounts[0].payments[0].method,method);
 }
});
