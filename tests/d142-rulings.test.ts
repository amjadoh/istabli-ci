// إسطبلي (D-142): أحكام مراجعة القرارات القديمة (25 ديسمبر 2026). رقم كل اختبار رقم الحكم. الأمثلة بـ100.00 للمرة ونوفمبر 2026: الاثنين 2 و9 و16 و23 و30.
import { screen } from "./screen";
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, offerVersion, type Actor, type Row, type State } from "../functions/src/domain";
import { applyNow as applyCommand } from "./ownership";
import { recordDueServices } from "../functions/src/service-schedule";
import { agreedTimes, countTimes, latestTimes } from "../functions/src/service-times";
import { serviceRevenue } from "../functions/src/services";
import { boardingOfferFirst } from "../functions/src/boarding-offer";
import { offerIsCurrent, offerKey } from "../functions/src/push-events";
import { needs } from "../functions/src/operate-needs";
import { describeServerMessage, renderServerMessage } from "../functions/src/server-messages";
import { horseAccount } from "../functions/src/accounts";
import { Sim } from "./independent-ledger/kit";

mock.timers.setTime(Date.parse("2026-11-10T12:00:00Z"));
const { HorseServicesPanel, RequestReviewForm, RequestServicesSummary } = await import("../src/services-ui");
const { ServiceOccurrence, ServiceDayPanel } = await import("../src/service-day");
const { ServiceRequestCard } = await import("../src/service-requests");
const { AcceptOffer } = await import("../src/accept-offer");
const { boardingOfferMonth } = await import("../src/offer-month");
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" }, staff: Actor = { uid: "emp", role: "employee", displayName: "سالم" }, fahd: Actor = { uid: "u1", role: "owner", displayName: "فهد", ownerRecordId: "o1" };
const PLAN = (mode = "confirm", days = [1]) => ({ mode, days, time: "08:00" });
const walk = (schedule: unknown, extra = {}) => ({ id: "walk", name: "تمشية", kind: "horse", billing: "per_use", unit: "time", price: 100, active: true, inRegistration: true, ...(schedule ? { schedule } : {}), ...extra });
const stable = (schedule: unknown = PLAN()) => ({ ...emptyState(), services: [walk(schedule)],
  horses: [{ id: "barq", name: "برق", ownerId: "o1", ownerName: "فهد", status: "boarding", entryDate: "2026-11-01", dueDate: "2026-11-01", boardingFee: 0, paymentTiming: "end", feeding: [] }] }) as unknown as State;
let seq = 0;
const at = (day: string, time = "12:00") => `${day}T${time}:00Z`;
const run = (s: State, a: Actor, action: string, id: string | undefined, data: Record<string, any>, now: string) => { const x = structuredClone(s); recordDueServices(x, now); return applyCommand(x, a, { action, id, requestId: "d142_" + ++seq + "_id", data }, now); };
const until = (s: State, day: string) => { const x = structuredClone(s); recordDueServices(x, at(day)); return x; };
/** مالك الخيل يطلبها بعدد، والإسطبل يوافق. */
const joined = (s: State, times: number | undefined, now = at("2026-11-01", "03:00"), days?: number[]) => {
  const x = run(s, fahd, "service.add.request", "barq", { serviceId: "walk", expectedPrice: 100, expectedSchedule: s.services[0].schedule || null, times }, now);
  return run(x, admin, "service.add.review", x.registrationRequests.at(-1)!.id, { decision: "approve", price: 100, days }, now);
};
const row = (s: State, day: string) => s.horses[0].serviceCharges.find((c: Row) => c.scheduledFor === day) as Row;
const decide = (s: State, day: string, decision: "done" | "skip", now: string, quantity = 1, who = admin) => run(s, who, "service.performance", "barq", { chargeId: row(s, day).id, version: row(s, day).version, decision, quantity, reason: "تصحيح" }, now);
const card = (s: State, plan: Row | Record<string, any>, now: string) => run(s, admin, "horse.services.save", "barq", { services: [{ serviceId: "walk", price: 100, ...plan }] }, now);
const revenue = (s: State, month = "2026-11") => serviceRevenue(s.horses[0], month);
const count = (s: State, month = "2026-11") => { const x = countTimes(s.horses[0], "walk", month); return [x.done, x.waiting]; };
const act = (sent: any[] = [], answer: unknown = true) => async (action: string, id?: string, data?: any) => { sent.push({ action, id, data }); return answer as boolean; };

test("3: ثلاثة مواعيد معلّقة ثم إنقاص العدد إلى مرة: يسري من ديسمبر، والشاشة تقوله، ونوفمبر على ثلاث، وتأكيد فوق الحد مرفوض", async () => {
  const s = until(joined(stable(), 3), "2026-11-17"); // 2 و9 و16 تنتظر التأكيد
  assert.deepEqual(count(s), [0, 3]);
  const less = card(s, { times: 1 }, at("2026-11-17")), entry = less.horses[0].services[0];
  assert.deepEqual([agreedTimes(entry, "2026-11"), agreedTimes(entry, "2026-12")], [3, 1]);
  let done = less; for (const day of ["2026-11-02", "2026-11-09", "2026-11-16"]) done = decide(done, day, "done", at("2026-11-17"), 1, staff);
  assert.deepEqual([revenue(done), count(done)], [300, [3, 0]]);
  assert.equal(count(until(done, "2026-12-31"), "2026-12")[1], 1);
  // تأكيد بكمية مرتين يستهلك من الحد: 2 + 1 = 3، والموعد الثالث لا يُحتسب.
  const two = decide(decide(less, "2026-11-02", "done", at("2026-11-17"), 2), "2026-11-09", "done", at("2026-11-17"));
  assert.throws(() => decide(two, "2026-11-16", "done", at("2026-11-17")), /اكتمل عدد مرات الخدمة/);
  mock.timers.setTime(Date.parse(at("2026-11-17")));
  const panel = screen(HorseServicesPanel, { state: s, horse: s.horses[0], actor: admin, act: act() });
  assert.match(panel.text(), /3 مرات في الشهر، تم منها 0 هذا الشهر · تنتظر التأكيد: 3/);
  await panel.press("تعديل الخدمات والأسعار"); await panel.fill(/^كم مرة في الشهر؟/, "1");
  assert.match(panel.text(), /يسري العدد الجديد من ديسمبر 2026/);
});
test("4: «لم تتم» متأخرة: موعد تخطاه الحد يعود بانتظار التأكيد فلا يضيع، ولو كانت الخدمة آلية", () => {
  for (const mode of ["confirm", "auto"]) {
    const s = until(joined(stable(PLAN(mode)), 1, at("2026-11-20")), "2026-11-30"); // 23، ثم 30 تخطاه الحد
    assert.equal(row(s, "2026-11-30"), undefined);
    const back = decide(s, "2026-11-23", "skip", at("2026-11-30", "13:00"));
    assert.deepEqual([row(back, "2026-11-30").pending, revenue(back)], [true, 0], mode);
    assert.equal(revenue(decide(back, "2026-11-30", "done", at("2026-11-30", "14:00"))), 100);
    // ولا يعود موعد ثانٍ فوق العدد.
    assert.throws(() => decide(decide(back, "2026-11-30", "done", at("2026-11-30", "14:00")), "2026-11-23", "done", at("2026-11-30", "15:00")), /اكتمل/);
  }
});
test("4: رجوع خيل خرج بالخطأ: ما لم يتسع له العدد يعود معلّقًا لو تحرر مكان، ونقل الملكية: المتخطى قبل يومه على المالك القديم", () => {
  let s = until(joined(stable(PLAN("auto")), 2), "2026-11-10"); // 2 و9
  s = run(s, admin, "horse.checkout", "barq", { exitDate: "2026-11-05", exitReason: "customer_request" }, at("2026-11-10"));
  s = decide(s, "2026-11-02", "done", at("2026-11-10", "13:00"), 2);
  s = run(s, admin, "horse.restore", "barq", { entryDate: "2026-11-05" }, at("2026-11-10", "14:00"));
  assert.deepEqual([revenue(s), count(s)], [200, [2, 0]]);
  s = decide(s, "2026-11-02", "done", at("2026-11-10", "15:00"), 1);
  assert.deepEqual([row(s, "2026-11-09").pending, revenue(s)], [true, 100]);
  // نقل 12 نوفمبر و«يبقى على القديم»: موعد 2 معلّق و9 تخطاه الحد. «لم تتم» يوم 2 ثم تأكيد 9: الـ100 على القديم لا الجديد.
  const k = new Sim("held", ["fahd:فهد", "saad:سعد"]), h = k.horse("2026-11-01", "نجمة", "fahd", { boardingFee: 0 }), svc = k.do("2026-11-01", "service.save", { kind: "horse", name: "تمشية", billing: "per_use", unit: "time", price: 100, schedule: PLAN() });
  k.do("2026-11-01", "horse.services.save", { services: [{ serviceId: svc, price: 100, times: 1 }] }, h);
  k.do("2026-11-12", "horse.save", { ...k.terms(h), ownerId: "saad", ownerTransfer: "keep" }, h);
  const settle = (day: string, decision: string, time: string) => k.do("2026-11-12", "service.performance", { chargeId: `schedule_${svc}_${day}`, version: 0, decision, reason: "مراجعة" }, h, time);
  settle("2026-11-02", "skip", "10:00:00"); settle("2026-11-09", "done", "11:00:00");
  assert.deepEqual(["fahd", undefined].map((key) => horseAccount(k.s, k.h(h), "2026-11-12", "2026-11-30", key).items.reduce((n, x) => n + x.amount, 0)), [100, 0]);
});
test("5: تسجيل يدوي يغطي موعد يومه ولو اكتمل به العدد، وإلغاؤه يعيد الموعد معلّقًا؛ وموعد أُكّد مرتين يعود مبلغه كاملًا", () => {
  const manual = (times: number) => {
    let s = run(joined(stable(null), times), staff, "service.record", undefined, { horseId: "barq", serviceId: "walk", quantity: 1, date: "2026-11-16", expectedUnitPrice: 100 }, at("2026-11-16", "03:00"));
    s = run(s, admin, "service.save", "walk", walk(PLAN("auto")), at("2026-11-16", "03:10"));
    return until(card(s, { applySchedule: true, days: [1] }, at("2026-11-16", "03:20")), "2026-11-16");
  };
  const cancel = (s: State) => run(s, admin, "service.record.cancel", "barq", { chargeId: s.horses[0].serviceCharges[0].id, reason: "تكرار" }, at("2026-11-16", "13:00"));
  const one = manual(1);
  assert.deepEqual([!!row(one, "2026-11-16").coveredBy, revenue(one), count(one)], [true, 100, [1, 0]]);
  assert.deepEqual([row(cancel(one), "2026-11-16").pending, revenue(cancel(one)), count(cancel(one))], [true, 0, [0, 1]]);
  const two = decide(manual(2), "2026-11-16", "done", at("2026-11-16", "12:30"), 2);
  assert.deepEqual([revenue(two), count(two)], [200, [2, 0]]);
  assert.deepEqual([revenue(cancel(two)), count(cancel(two))], [200, [2, 0]], "العدد مرتان والمبلغ مرتان");
});

/* -------- العرض -------- */
const NOV1 = at("2026-11-01", "03:00"), DAY = "2026-11-01";
const setup = (extra = {}) => [{ id: "main", boardingDueTiming: "end", boardingBasis: "per_day", ...extra }];
const asked = (services: string[] = [], serviceTimes = {}) => { const s = { ...stable(), horses: [], settings: setup() } as unknown as State;
  return run(s, fahd, "request.create", undefined, { horseName: "نسيم", age: "5", requestType: "boarding", services, serviceTimes }, NOV1); };
const last = (s: State) => s.registrationRequests.at(-1)!;
const offer = (s: State, data: Record<string, any>, who = admin, now = NOV1) => run(s, who, "request.review", last(s).id, { status: "awaiting_owner_approval", ...(last(s).status === "awaiting_owner_approval" ? { expectedOffer: offerVersion(last(s)) } : {}), ...data }, now);
const accept = (s: State, day = DAY, now = NOV1, version = offerVersion(last(s))) => run(s, fahd, "request.accept", last(s).id, { expectedOffer: version, expectedDay: day }, now);
const ONE = [{ serviceId: "walk", price: 100, times: 2, days: [1] }];
test("6: خدمة بالمرة يقترحها الإسطبل: بلا عدد تُرفض، وبعددها تُعرض باسمه ومبلغه، والموافقة عليها موافقة على العدد", async () => {
  const s = asked();
  assert.throws(() => offer(s, { boardingFee: 1500, services: [{ serviceId: "walk", price: 100 }] }), /اكتب عدد مرات الخدمة «تمشية» في الشهر/);
  const sent = offer(s, { boardingFee: 1500, services: ONE });
  const summary = () => screen(RequestServicesSummary, { request: last(sent) }).text();
  assert.match(summary(), /اقترحها الإسطبل: مرتان في الشهر، 200\.00 ر\.س على الأكثر/);
  const horse = until(accept(sent), "2026-11-30").horses[0];
  assert.deepEqual([latestTimes(horse.services[0]), countTimes(horse, "walk", "2026-11")], [2, { done: 0, waiting: 2 }]);
  // تعديل ثانٍ لا ينسبها لمالك الخيل، وما طلبه هو يبقى بعدده لا بعدد يكتبه الإسطبل.
  assert.equal(last(offer(sent, { boardingFee: 1600, services: ONE })).services[0].proposed, true);
  const own = offer(asked(["walk"], { walk: 1 }), { boardingFee: 1500, services: [{ serviceId: "walk", price: 100, times: 4 }] });
  assert.deepEqual([last(own).services[0].times, last(own).services[0].proposed], [1, undefined]);
  mock.timers.setTime(Date.parse(NOV1));
  const calls: any[] = [], form = screen(RequestReviewForm, { state: s, request: last(s), onDone: () => {}, act: act(calls) });
  await form.fill("رسوم الإيواء الشهرية", "1500"); await form.check(/^تمشية/); assert.doesNotMatch(form.text(), /· طلبها المالك|كل مواعيد الخدمة/);
  await form.press("إرسال العرض للمالك"); assert.equal(calls.length, 0); assert.match(form.text(), /اكتب عدد مرات الخدمة «تمشية»/);
  await form.fill(/^كم مرة في الشهر؟/, "2"); await form.press("إرسال العرض للمالك");
  assert.deepEqual(calls[0].data.services, [{ serviceId: "walk", price: 100, times: 2, days: [1] }]);
});
test("7: خدمة أُوقفت أو تغيّرت أيامها: لا تُرسل في عرض، والموافقة تعيد العرض إلى الإسطبل برسالة ولا تسجّل الخيل", async () => {
  const sent = offer(asked(["walk"], { walk: 2 }), { boardingFee: 1500, services: ONE });
  const change = (s: State, extra: Record<string, any>) => run(s, admin, "service.save", "walk", { ...walk(PLAN()), ...extra }, NOV1);
  const stopped = change(sent, { active: false }), moved = change(sent, { schedule: PLAN("confirm", [3]) });
  assert.throws(() => offer(stopped, { boardingFee: 1500, services: ONE }), /الخدمة «تمشية» موقوفة\. أزلها من العرض/);
  assert.throws(() => offer(moved, { boardingFee: 1500, services: [{ serviceId: "walk", price: 100 }] }), /تغيّرت أيام الخدمة «تمشية»/);
  for (const [s, change, says] of [[stopped, "stopped", /الخدمة «تمشية» موقوفة الآن/], [moved, "days", /تغيّرت أيام الخدمة «تمشية»/]] as const) {
    const back = accept(s);
    assert.deepEqual([last(back).status, last(back).returned, back.horses.length], ["reviewing", { name: "تمشية", change }, 0]);
    const { returnedText } = await import("../src/service-times"); assert.match(returnedText(last(back)), says);
    assert.throws(() => offer(back, { boardingFee: 1500, services: [] }, staff), /لمالك الإسطبل أو نائبه/, "عرض أُرسل ثم عاد: P-087");
    const again = offer(back, { boardingFee: 1500, services: change === "days" ? [{ serviceId: "walk", price: 100, days: [3] }] : [] });
    assert.deepEqual([offerVersion(last(again)), last(again).returned, accept(again).horses.length], [2, undefined, 1]);
  }
  assert.ok(needs["request.accept"].includes("services"));
  // عرض إضافة خدمة لخيل: مثله.
  let s = run(stable(), fahd, "service.add.request", "barq", { serviceId: "walk", expectedPrice: 100, expectedSchedule: PLAN(), times: 2 }, NOV1);
  s = run(s, admin, "service.add.review", last(s).id, { decision: "offer", price: 90, days: [1] }, NOV1);
  s = run(change(s, { schedule: PLAN("confirm", [1, 3]) }), fahd, "service.add.respond", last(s).id, { decision: "accept", expectedPrice: 90 }, NOV1);
  assert.equal(last(s).status, "approved", "زادت الأيام وأيامه منها");
  let t = run(stable(PLAN("confirm", [1, 3])), fahd, "service.add.request", "barq", { serviceId: "walk", expectedPrice: 100, expectedSchedule: PLAN("confirm", [1, 3]), times: 2 }, NOV1);
  t = change(t, { schedule: PLAN("confirm", [3, 5]) });
  assert.throws(() => run(t, admin, "service.add.review", last(t).id, { decision: "approve", price: 100 }, NOV1), /تغيّرت أيام الخدمة/);
  assert.throws(() => run(t, admin, "service.add.review", last(t).id, { decision: "approve", price: 100, days: [5] }, NOV1), /من أيام الخدمة/, "الجمعة لم يرها مالك الخيل");
  const shown = screen(ServiceRequestCard, { request: last(t), actor: admin, act: act(), ask: () => {}, horse: t.horses[0], service: t.services[0] }).text();
  assert.match(shown, /الأربعاء/); assert.doesNotMatch(shown.split("أيام الخدمة لهذا الخيل")[1], /الاثنين|الجمعة/);
  t = run(t, admin, "service.add.review", last(t).id, { decision: "offer", price: 90, days: [3] }, NOV1);
  t = run(change(t, { schedule: PLAN("confirm", [5]) }), fahd, "service.add.respond", last(t).id, { decision: "accept", expectedPrice: 90 }, NOV1);
  assert.deepEqual([last(t).status, last(t).returned?.change, last(t).offeredPrice, (t.horses[0].services || []).length], ["pending", "days", undefined, 0]);
});
test("8: تعديل ملاحظة العرض وحدها لا يغيّر أساس الاحتساب ولا جدول الخدمة، ولو تغيّرت إعدادات الإسطبل والدليل: أول الرسوم 350.00", async () => {
  const nov24 = at("2026-11-24"), sent = offer(asked(["walk"], { walk: 2 }), { boardingFee: 1500, services: ONE, billingStartMonth: "" });
  const later = { ...run(sent, admin, "service.save", "walk", { ...walk({ mode: "auto", days: [1, 3], time: "10:00" }), price: 130 }, nov24), settings: setup({ boardingBasis: "full_month" }) } as State;
  mock.timers.setTime(Date.parse(nov24));
  const calls: any[] = [], form = screen(RequestReviewForm, { state: later, request: last(later), onDone: () => {}, act: act(calls) });
  assert.match(form.text(), /350\.00/); // 1,500 ÷ 30 × 7 أيام
  await form.fill("ملاحظات الإسطبل للمالك", "أهلًا بكم"); await form.press("إرسال العرض المعدّل");
  const after = last(run(later, admin, "request.review", last(later).id, calls[0].data, nov24));
  assert.deepEqual([after.supervisorNotes, after.billingPolicy, after.billingStartMonth, after.services], ["أهلًا بكم", "per_day", "", last(sent).services]);
  assert.equal(boardingOfferFirst(after, "2026-11-24").boarding, 350);
});
test("9: العرض يقول «أول رسوم الإيواء والخدمات الشهرية»، ومعه أن الخدمات بالمرة تُضاف بعد تنفيذها", () => {
  const sent = offer(asked(["walk"], { walk: 1 }), { boardingFee: 1500, services: [{ serviceId: "walk", price: 100 }], billingStartMonth: "2026-12" });
  assert.equal(boardingOfferMonth(last(sent), DAY).replace(/[\u2066-\u2069]/g, ""), "أول رسوم الإيواء والخدمات الشهرية: 1,500.00 ر.س عن ديسمبر 2026 كاملًا إن وافقت اليوم، وموعد استحقاقها 31/12/2026. الخدمات حسب عدد المرات تُضاف بعد تنفيذها.");
  assert.doesNotMatch(boardingOfferMonth({ ...last(sent), services: [] }, DAY), /حسب عدد المرات/);
});
test("10: وافق بعد منتصف الليل: 48.39 يوم 31 ديسمبر صارت 1,500.00 يوم 1 يناير، فيرفض الخادم وتعرض النافذة القيم الجديدة قبل الإرسال", async () => {
  const dec31 = at("2026-12-31", "20:59"), jan1 = at("2026-12-31", "21:01"), base = asked();
  base.settings = setup({ boardingDueTiming: "start" }) as any; Object.assign(last(base), { paymentTiming: "start" });
  const sent = offer(base, { boardingFee: 1500, services: [] });
  assert.deepEqual([boardingOfferFirst(last(sent), "2026-12-31").boarding, boardingOfferFirst(last(sent), "2027-01-01").boarding], [48.39, 1500]);
  assert.throws(() => accept(sent, "2026-12-31", jan1), /تغيّر اليوم فتغيّرت أول الرسوم أو موعدها/);
  assert.throws(() => run(sent, fahd, "request.accept", last(sent).id, { expectedOffer: 1 }, dec31), /راجع العرض قبل الرد عليه/);
  assert.equal(accept(sent, "2026-12-31", dec31).horses.length, 1);
  // يوم تغيّر ولم يتغيّر مبلغ ولا موعد: يُقبل.
  const full = structuredClone(sent); Object.assign(last(full), { billingPolicy: "full_month", paymentTiming: "end" });
  assert.equal(accept(full, "2026-12-30", dec31).horses.length, 1);
  let day = "2026-12-31", current: Row = last(sent), closed = 0; const calls: any[] = [];
  const view = screen(AcceptOffer, { request: last(sent), live: () => current, today: () => day, visitor: false, act: act(calls), onDone: () => { closed++; } });
  assert.match(view.text(), /48\.39 ر\.س عن يوم واحد من ديسمبر 2026/);
  day = "2027-01-01"; await view.press("تأكيد العملية");
  assert.equal(calls.length, 0); assert.match(view.text(), /تغيّرت قيم العرض أو موعده بعد فتحه/); assert.match(view.text(), /1,500\.00 ر\.س عن يناير 2027 كاملًا/);
  // وعدّله الإسطبل وهي مفتوحة.
  current = { ...current, boardingFee: 1800, offerVersion: 2 }; await view.press("تأكيد العملية");
  assert.equal(calls.length, 0); assert.match(view.text(), /1,800\.00/);
  await view.press("تأكيد العملية");
  assert.deepEqual([calls[0].data, closed], [{ expectedOffer: 2, expectedDay: "2027-01-01" }, 1]);
});

/* -------- البنود 16 إلى 20 -------- */
test("16: أول موعد في البطاقة من الأيام المختارة لهذا الخيل: الأربعاء 4 نوفمبر لا الاثنين 2، وبعد شهر اكتمل عدده", async () => {
  mock.timers.setTime(Date.parse(NOV1));
  const s = stable(PLAN("auto", [1, 3])), panel = screen(HorseServicesPanel, { state: s, horse: s.horses[0], actor: admin, act: act() });
  await panel.press("تعديل الخدمات والأسعار"); await panel.check(/^تمشية/);
  assert.match(panel.text(), /02\/11\/2026/);
  await panel.press("الاثنين"); assert.match(panel.text(), /04\/11\/2026/); assert.doesNotMatch(panel.text(), /02\/11\/2026/);
  await panel.press("الأربعاء"); assert.ok(panel.button("حفظ").disabled, "بلا أيام");
  const used = run(until(joined(stable(PLAN("auto")), 1), "2026-11-10"), admin, "horse.services.save", "barq", { services: [] }, at("2026-11-10"));
  mock.timers.setTime(Date.parse(at("2026-11-10")));
  const again = screen(HorseServicesPanel, { state: used, horse: used.horses[0], actor: admin, act: act() });
  await again.press("تعديل الخدمات والأسعار"); await again.check(/^تمشية/);
  assert.match(again.text(), /07\/12\/2026/); assert.match(again.text(), /وافق مالك الخيل على مرة واحدة في الشهر/);
});
test("17: تطبيق جدول لا يكفي العدد المحفوظ (8 مرات، الاثنين وحده): الخادم يرفض، و«حفظ» معطّل", async () => {
  let s = joined(stable(null), 8);
  s = run(s, admin, "service.save", "walk", walk(PLAN("auto")), NOV1);
  assert.throws(() => card(s, { applySchedule: true }, NOV1), /الأيام المختارة لا تكفي عدد المرات/);
  mock.timers.setTime(Date.parse(NOV1));
  const panel = screen(HorseServicesPanel, { state: s, horse: s.horses[0], actor: admin, act: act() });
  await panel.press("تعديل الخدمات والأسعار"); assert.ok(!panel.button("حفظ").disabled);
  await panel.check(/^تطبيق جدول الخدمة/); assert.ok(panel.button("حفظ").disabled);
  assert.equal(latestTimes(card(s, { applySchedule: true, times: 4 }, NOV1).horses[0].services[0]), 4);
});
test("18: أزرار «خدمات اليوم» بشرط الخادم: شهر مقفل بلا زر وبسببه، والمفتوح للتعديل لمالك الإسطبل وحده، وخدمة سعرها صفر يصحّحها الموظف", () => {
  const s = until(joined(stable(), 3), "2026-11-17"), show = (x: State, role: string, day = "2026-11-02") => { const horse = x.horses[0]; return screen(ServiceOccurrence, { horse, record: row(x, day), act: act(), role, busy: false, books: { financialPeriods: x.financialPeriods.map((p) => role === "employee" && p.reopened ? { ...p, closed: true } : p) } }); };
  assert.deepEqual(show(s, "employee").buttons(), ["عدد المرات: 1", "تأكيد التنفيذ", "لم تتم"]);
  const closed = { ...s, financialPeriods: [{ id: "2026-11", closed: true }] } as State, open = { ...s, financialPeriods: [{ id: "2026-11", closed: false, reopened: true }] } as State;
  for (const [x, role, buttons] of [[closed, "admin", 0], [closed, "employee", 0], [open, "employee", 0], [open, "admin", 3]] as const) assert.equal(show(x, role).buttons().length, buttons, role);
  assert.match(show(closed, "admin").text(), /هذا الشهر محفوظ ومقفل/);
  // واللوحة نفسها بأشهر الموظف، ويومها 2 نوفمبر.
  mock.timers.setTime(Date.parse(at("2026-11-02")));
  const early = until(joined(stable(), 3), "2026-11-02"), panel = (x: State, role: string) => screen(ServiceDayPanel, { state: x, act: act(), role }).buttons();
  assert.ok(panel(early, "employee").includes("تأكيد التنفيذ"));
  assert.ok(!panel({ ...early, financialPeriods: [{ id: "2026-11", closed: false, reopened: true }] } as State, "employee").includes("تأكيد التنفيذ"));
  assert.ok(!panel({ ...early, financialPeriods: [], closedMonths: ["2026-11"] } as State, "employee").includes("تأكيد التنفيذ"));
  // سعر صفر: التصحيح لا يغيّر مبلغًا.
  const free = decide(until(card(joined(stable(), 3), { price: 0 }, NOV1), "2026-11-03"), "2026-11-02", "done", at("2026-11-03"));
  assert.deepEqual(show(free, "employee").buttons(), ["تصحيح", "لم تتم"]);
  assert.equal(count(decide(free, "2026-11-02", "skip", at("2026-11-03"), 1, staff))[0], 0);
  const paid = decide(s, "2026-11-02", "done", at("2026-11-17"));
  assert.deepEqual(show(paid, "employee").buttons(), []); assert.deepEqual(show(paid, "admin").buttons(), ["تصحيح", "لم تتم"]);
});
test("19: إشعار النسخة الأولى المتأخر لا يصل بعد تعديلها، ومفتاحه الطلب ونسخته", () => {
  const one = { status: "awaiting_owner_approval", reviewedAt: "x" }, two = { ...one, offerVersion: 2 };
  assert.deepEqual([offerIsCurrent(one, two), offerIsCurrent(two, two), offerIsCurrent(one, one), offerIsCurrent(one, { status: "approved" }), offerIsCurrent(one, undefined), offerIsCurrent({ status: "approved" }, { status: "approved", offerVersion: 2 })], [false, true, true, false, false, true]);
  assert.deepEqual([offerKey("r1", one, "e1"), offerKey("r1", two, "e2"), offerKey("r1", two, "e3"), offerKey("r1", { status: "approved" }, "e4")], ["offer:r1:1", "offer:r1:2", "offer:r1:2", "e4"]);
});
test("20: مصروف 510 ونوفمبر وحده 450 وأكتوبر مفتوح للتعديل: حفظ المبلغ نفسه لا يغيّر شهرًا، والتعديل إلى 610 يدخل المفتوح", () => {
  const k = new Sim("same"); k.horse("2026-10-01", "برق", "fahd"); k.roll("2026-11-01");
  const bill = k.do("2026-11-02", "expense.save", { name: "كهرباء", cost: 510, frequency: "monthly", startMonth: "", expenseKind: "operating", expenseCategory: "other", chargedTo: "stable", allocationScope: "all_active", horseIds: [] });
  k.roll("2026-12-01"); for (const m of ["2026-11", "2026-10"]) k.reopen("2026-12-02", m);
  k.do("2026-12-03", "expense.save", { monthScope: "month", month: "2026-11", cost: 450 }, bill);
  const costs = () => ["2026-10", "2026-11", "2026-12"].map((m) => k.sum(m, "2026-12-03").other), source = () => k.s.expenses.find((e: Row) => e.id === bill);
  assert.deepEqual(costs(), [0, 450, 510]);
  k.do("2026-12-03", "expense.save", { ...source(), cost: 510 }, bill); assert.deepEqual(costs(), [0, 450, 510]);
  k.do("2026-12-03", "expense.save", { ...source(), cost: 610 }, bill); assert.deepEqual(costs(), [610, 450, 610]);
});
test("رسائل الأحكام بالإنجليزية", () => {
  for (const text of ["اكتب عدد مرات الخدمة «Walk» في الشهر", "الخدمة «Walk» موقوفة. أزلها من العرض أو أعد تفعيلها أولًا", "تغيّرت أيام الخدمة «Walk» في الدليل. اختر أيام هذا الخيل من جديد", "تغيّر اليوم فتغيّرت أول الرسوم أو موعدها. راجع العرض ثم وافق عليه", "تعديل عرض أُرسل لمالك الإسطبل أو نائبه", "حدّث الصفحة ثم راجع العرض قبل الرد عليه"])
    assert.doesNotMatch(renderServerMessage(describeServerMessage(text), "en") || "ء", /[\u0600-\u06ff]/, text);
});
