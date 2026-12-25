// إسطبلي (D-142، نص أمجد ٢٧ نوفمبر): «خدمة محسوبه بعدد معين بالشهر اذا خرج بعد مرتين يدفع حقها... قيمتها 100 واختار المالك يبغاها 3 مرات».
import { screen } from "./screen";
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type Row, type State } from "../functions/src/domain";
import { recordDueServices, suggestedDays } from "../functions/src/service-schedule";
import { agreedTimes, countTimes, latestTimes, maxDone } from "../functions/src/service-times";
import { serviceRevenue } from "../functions/src/services";
import { horseAccount } from "../functions/src/accounts";

mock.timers.enable({ apis: ["Date"], now: new Date("2026-11-01T03:00:00Z") });
const { AddServiceRequest, ServiceRequestCard } = await import("../src/service-requests");
const { HorseServicesPanel } = await import("../src/services-ui");
const { ServiceOccurrence } = await import("../src/service-day");
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" }, staff: Actor = { uid: "emp", role: "employee", displayName: "سالم" }, fahd: Actor = { uid: "u1", role: "owner", displayName: "فهد", ownerRecordId: "o1" };
/** «برق» بلا رسوم إيواء، و«تمشية» 100 للمرة: الاثنين والأربعاء والسبت 08:00. نوفمبر 2026 يبدأ الأحد: الاثنين 2 و9 و16 و23 و30. */
const PLAN = { mode: "auto", days: [1, 3, 6], time: "08:00" };
const stable = (schedule: Row | null = PLAN as any) => { const s = emptyState();
  s.horses = [{ id: "barq", name: "برق", ownerId: "o1", ownerName: "فهد", status: "boarding", entryDate: "2026-11-01", dueDate: "2026-11-01", boardingFee: 0, paymentTiming: "end", feeding: [] }] as any;
  s.services = [{ id: "walk", name: "تمشية", kind: "horse", billing: "per_use", unit: "time", price: 100, active: true, inRegistration: true, ...(schedule ? { schedule } : {}) }] as any;
  return s; };
const times = (s: State, month = "2026-11") => agreedTimes(s.horses[0].services[0], month);
const monthTimes = (h: Row, id: string, month: string) => { const x = countTimes(h, id, month); return x.done + x.waiting; };
let seq = 0;
const run = (s: State, a: Actor, action: string, id: string | undefined, data: Record<string, any>, at = "2026-11-01T03:00:00Z") => applyCommand(s, a, { action, id, requestId: "t148_" + ++seq, data }, at);
const ask = (s: State, extra: Record<string, any> = { times: 3 }) => run(s, fahd, "service.add.request", "barq", { serviceId: "walk", expectedPrice: 100, expectedSchedule: s.services[0].schedule || null, ...extra });
const approve = (s: State, extra: Record<string, any> = { days: [1] }, who = admin) => run(s, who, "service.add.review", s.registrationRequests.at(-1)!.id, { decision: "approve", price: 100, ...extra });
const until = (s: State, day: string) => { const x = structuredClone(s); recordDueServices(x, day + "T12:00:00Z"); return x; };
const days = (s: State) => ((s.horses[0].serviceCharges || []) as Row[]).filter((c) => !c.cancelled).map((c) => c.scheduledFor || c.date);

test("3 مرات بـ100: ثلاثة مواعيد في الشهر = 300، والشهر التالي ثلاثة غيرها", () => {
  const s = approve(ask(stable()));
  assert.deepEqual([s.horses[0].services[0].schedule, times(s)], [{ mode: "auto", days: [1], time: "08:00" }, 3]);
  const nov = until(s, "2026-11-30");
  assert.deepEqual(days(nov), ["2026-11-02", "2026-11-09", "2026-11-16"]);
  assert.equal(serviceRevenue(nov.horses[0], "2026-11"), 300);
  assert.deepEqual(days(until(nov, "2026-12-31")).slice(3), ["2026-12-07", "2026-12-14", "2026-12-21"]);
});
test("«اذا خرج بعد مرتين يدفع حقها»: خرج 10 نوفمبر، عليه 200 في الكشف", () => {
  let s = until(approve(ask(stable())), "2026-11-12");
  s = run(s, admin, "horse.checkout", "barq", { exitDate: "2026-11-10", exitReason: "customer_request" }, "2026-11-12T12:00:00Z");
  s = until(s, "2026-11-30");
  assert.equal(serviceRevenue(s.horses[0], "2026-11"), 200);
  assert.equal(horseAccount(s, s.horses[0], "2026-11-30").charged, 200);
});
test("«لم تتم» لا تُعدّ: الموعد التالي في الشهر يعوّضها، والمجموع 300", () => {
  let s = until(approve(ask(stable())), "2026-11-10");
  // «حسب الجدول تلقائيًا» محتسبة قبل «لم تتم»، فتصحيحها يغيّر مبلغًا: لمالك الإسطبل ونائبه (P-024)، والموظف يُرفض.
  const skip = (who: Actor) => run(s, who, "service.performance", "barq", { chargeId: "schedule_walk_2026-11-09", decision: "skip", version: 0, reason: "مطر" }, "2026-11-10T12:00:00Z");
  assert.throws(() => skip(staff), /يغيّر مبلغًا مسجّلًا/);
  s = skip(admin);
  s = until(s, "2026-11-30");
  assert.deepEqual(days(s), ["2026-11-02", "2026-11-16", "2026-11-23"]);
  assert.equal(serviceRevenue(s.horses[0], "2026-11"), 300);
  assert.equal(monthTimes(s.horses[0], "walk", "2026-11"), 3);
  // «على الأكثر» وعد: تصحيح 9 إلى «تمت» بعد أن عوّضها 23، أو «تمت» بكمية 2 على 16، يجعلها 4 مرات = 400، فيُرفض. وتأكيد موعد محسوب يمر.
  const done = (day: string, version: number, quantity = 1) => run(s, admin, "service.performance", "barq", { chargeId: "schedule_walk_" + day, decision: "done", quantity, version, reason: "تمت" }, "2026-11-30T12:00:00Z");
  assert.throws(() => done("2026-11-09", 1), /اكتمل عدد مرات الخدمة/);
  assert.throws(() => done("2026-11-16", 0, 2), /اكتمل عدد مرات الخدمة/);
  assert.equal(serviceRevenue(done("2026-11-16", 0).horses[0], "2026-11"), 300);
});
test("بلا عدد (نسخة قديمة من التطبيق): كل المواعيد كما كان، 13 مرة = 1,300", () => {
  const s = approve(ask(stable(), {}), {});
  assert.equal(s.horses[0].services[0].timesHistory, undefined);
  assert.equal(serviceRevenue(until(s, "2026-11-30").horses[0], "2026-11"), 1300);
});
test("الحدود في الخادم: العدد فوق مواعيد الخدمة، وأيام لا تكفي أو ليست من أيام الخدمة، وعدد غير صحيح", () => {
  assert.throws(() => ask(stable(), { times: 13 }), /عدد المرات أكثر/);
  assert.throws(() => approve(ask(stable(), { times: 8 }), { days: [1] }), /لا تكفي عدد المرات/);
  // الجمعة ليست من أيام «تمشية». وطلب بلا عدد لا يصير سبعة أيام (30 مرة بدل 13) بموافقة أحد، والموظف منهم.
  assert.throws(() => approve(ask(stable()), { days: [5] }), /من أيام الخدمة/);
  assert.throws(() => approve(ask(stable(), {}), { days: [0, 1, 2, 3, 4, 5, 6] }, staff), /من أيام الخدمة/);
  for (const times of [0, 2.5, -1, "x"]) assert.throws(() => ask(stable(), { times }), /اختر عدد المرات/);
  assert.deepEqual([suggestedDays([1, 3, 6], 3), suggestedDays([1, 3, 6], 8), suggestedDays([1, 3, 6], 12), suggestedDays([1, 3, 6])], [[1], [1, 3], [1, 3, 6], [1, 3, 6]]);
});
test("عرض معدّل: الأيام في العرض قبل موافقة مالك الخيل، والموظف يوافق كمالك الإسطبل (P-017)", () => {
  const asked = ask(stable()), id = asked.registrationRequests.at(-1)!.id;
  const offered = run(asked, staff, "service.add.review", id, { decision: "offer", price: 90, days: [3] }), r = offered.registrationRequests.at(-1)!;
  assert.deepEqual([r.schedule, r.times], [{ mode: "auto", days: [3], time: "08:00" }, 3]);
  const s = run(offered, fahd, "service.add.respond", id, { decision: "accept", expectedPrice: 90 });
  assert.equal(serviceRevenue(until(s, "2026-11-30").horses[0], "2026-11"), 270);
});
test("بلا جدول (الحكم 2): حد مالك الخيل على التسجيل اليدوي: مرتان = 200، والثالثة مرفوضة، وفي الشهر التالي تُقبل", () => {
  let s = approve(ask(stable(null), { times: 2 }), {});
  assert.equal(times(s), 2);
  const record = (x: State, day: string, quantity = 1, who = staff) => run(x, who, "service.record", undefined, { horseId: "barq", serviceId: "walk", quantity, date: day, expectedUnitPrice: 100 }, day + "T12:00:00Z");
  assert.throws(() => record(s, "2026-11-03", 3), /اكتمل عدد مرات الخدمة/);
  for (const day of ["2026-11-03", "2026-11-04"]) s = record(s, day);
  for (const who of [staff, admin]) assert.throws(() => record(s, "2026-11-05", 1, who), /اكتمل عدد مرات الخدمة/);
  assert.equal(serviceRevenue(s.horses[0], "2026-11"), 200);
  assert.equal(serviceRevenue(record(s, "2026-12-01").horses[0], "2026-12"), 100);
});
test("من بطاقة الخيل (P-022): الأيام تتغير، والعدد ينقص ولا يزيد على ما اختاره مالكه، وكله على المواعيد القادمة وحدها", () => {
  const save = (s: State, plan: Record<string, any>) => run(s, admin, "horse.services.save", "barq", { services: [{ serviceId: "walk", price: 100, ...plan }] }, "2026-11-10T12:00:00Z");
  const three = until(approve(ask(stable())), "2026-11-10");
  // 2 و9 مضت. الأربعاء والسبت: 11 تكمل الثلاث. وإنقاصها إلى 2: لا موعد بعدها هذا الشهر.
  assert.deepEqual(days(until(save(three, { days: [3, 6], times: 3 }), "2026-11-30")), ["2026-11-02", "2026-11-09", "2026-11-11"]);
  assert.deepEqual(days(until(save(three, { times: 2 }), "2026-11-30")), ["2026-11-02", "2026-11-09"]);
  for (const times of [4, null]) assert.throws(() => save(three, { times }), /بطلب من مالك الخيل/);
  assert.throws(() => save(three, { days: [5] }), /من أيام الخدمة/);
  // اشتراك قديم بلا عدد (2 و4 و7 و9 مضت): يُحدَّد له عدد 5 على الأربعاء والسبت، فيبقى له 11 وحده.
  const old = until(approve(ask(stable(), {}), {}), "2026-11-10");
  assert.deepEqual(days(until(save(old, { days: [3, 6], times: 5 }), "2026-11-30")), ["2026-11-02", "2026-11-04", "2026-11-07", "2026-11-09", "2026-11-11"]);
});
test("الحكم 1: إيقاف الخدمة من البطاقة وإعادتها يبقيان على عدد مالك الخيل: مرتان = 200 لا 500، والزيادة بطلبه وحده", () => {
  const day10 = "2026-11-10T12:00:00Z", save = (s: State, services: Row[] | any[]) => run(s, admin, "horse.services.save", "barq", { services }, day10);
  const stopped = save(until(approve(ask(stable(), { times: 2 })), "2026-11-10"), []); // 2 و9 نوفمبر
  assert.deepEqual([times(stopped), latestTimes(stopped.horses[0].services[0])], [2, 2]);
  for (const plan of [{}, { times: 2, days: [1] }, { times: 1, days: [1] }]) {
    const back = until(save(stopped, [{ serviceId: "walk", price: 100, ...plan }]), "2026-11-30");
    assert.equal(serviceRevenue(back.horses[0], "2026-11"), 200, JSON.stringify(plan));
  }
  for (const times of [3, null]) assert.throws(() => save(stopped, [{ serviceId: "walk", price: 100, times }]), /بطلب من مالك الخيل/);
  // مالك الخيل يطلبها بأربع: ما تم هذا الشهر محسوب منها.
  let s = run(stopped, fahd, "service.add.request", "barq", { serviceId: "walk", expectedPrice: 100, expectedSchedule: stopped.services[0].schedule, times: 4 }, day10);
  s = run(s, admin, "service.add.review", s.registrationRequests.at(-1)!.id, { decision: "approve", price: 100, days: [1] }, day10);
  assert.deepEqual(days(until(s, "2026-11-30")), ["2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23"]);
});
test("إيقاف الخدمة من الدليل ثم إرجاعها وتطبيق جدولها: العدد باقٍ على الخيل، فلا يزيد على مالكه", () => {
  let s = until(approve(ask(stable())), "2026-11-10");
  const service = (active: boolean, day: string) => { s = run(s, admin, "service.save", "walk", { kind: "horse", name: "تمشية", billing: "per_use", unit: "time", price: 100, schedule: PLAN, inRegistration: true, active }, day + "T12:00:00Z"); s = until(s, day); };
  service(false, "2026-11-10"); s = until(s, "2026-11-11"); service(true, "2026-11-12");
  s = run(s, admin, "horse.services.save", "barq", { services: [{ serviceId: "walk", price: 100, applySchedule: true }] }, "2026-11-12T12:00:00Z");
  s = until(s, "2026-11-30");
  assert.equal(times(s), 3);
  assert.deepEqual(days(s), ["2026-11-02", "2026-11-09", "2026-11-14"]);
});
test("خدمة أُوقفت بعد اكتمال عددها، وعدد أعلى في شهر لاحق: حد الشهر كما اتُّفق عليه فيه", () => {
  const at = "2026-11-24T12:00:00Z", perform = (s: State, day: string, decision: string, now = at) => { const row = s.horses[0].serviceCharges.find((c: Row) => c.scheduledFor === day);
    return run(s, admin, "service.performance", "barq", { chargeId: row.id, decision, quantity: 1, version: row.version, reason: "تصحيح" }, now); };
  let s = until(perform(until(approve(ask(stable())), "2026-11-10"), "2026-11-09", "skip", "2026-11-10T12:00:00Z"), "2026-11-24"); // 2 و16 و23
  s = run(s, admin, "horse.services.save", "barq", { services: [] }, at);
  assert.throws(() => perform(s, "2026-11-09", "done"), /اكتمل عدد مرات الخدمة/);
  // ديسمبر بأربع مرات: نوفمبر يبقى على ثلاث.
  const dec = "2026-12-01T03:00:00Z";
  s = run(s, fahd, "service.add.request", "barq", { serviceId: "walk", expectedPrice: 100, expectedSchedule: s.services[0].schedule, times: 4 }, dec);
  s = run(s, admin, "service.add.review", s.registrationRequests.at(-1)!.id, { decision: "approve", price: 100, days: [1] }, dec);
  assert.deepEqual([times(s), times(s, "2026-12")], [3, 4]);
  s = run(s, admin, "finance.reopen", undefined, { month: "2026-11", reason: "تصحيح" }, dec);
  assert.throws(() => perform(s, "2026-11-09", "done", dec), /اكتمل عدد مرات الخدمة/);
  assert.equal(serviceRevenue(until(s, "2026-12-31").horses[0], "2026-12"), 400);
});
test("خروج سُجّل بالخطأ ورجوع: ما أُلغي يعود حتى العدد وحده، ولو زاد الفريق كمية بينهما", () => {
  const at = "2026-11-17T12:00:00Z";
  let s = until(approve(ask(stable())), "2026-11-17"); // 2 و9 و16
  s = run(s, admin, "horse.checkout", "barq", { exitDate: "2026-11-05", exitReason: "customer_request" }, at);
  assert.equal(serviceRevenue(s.horses[0], "2026-11"), 100);
  const back = run(s, admin, "horse.restore", "barq", { entryDate: "2026-11-05" }, at);
  assert.equal(serviceRevenue(back.horses[0], "2026-11"), 300, "رجوع بلا تغيير يعيد الثلاث");
  s = run(s, admin, "service.performance", "barq", { chargeId: "schedule_walk_2026-11-02", decision: "done", quantity: 2, version: 0, reason: "مرتان" }, at);
  s = until(run(s, admin, "horse.restore", "barq", { entryDate: "2026-11-05" }, at), "2026-11-30");
  assert.equal(monthTimes(s.horses[0], "walk", "2026-11"), 3);
  assert.equal(serviceRevenue(s.horses[0], "2026-11"), 300);
});
test("تسجيل يدوي قبل ربط الجدول يُعدّ من العدد مرة واحدة، والتسجيل فوق العدد مرفوض", () => {
  // اشتراك له عدد بلا جدول سارٍ (أُضيف جدول الخدمة بعده): مرتان يدويًا يوم 2، ثم 9 و16 من الجدول = 4.
  let s = approve(ask(stable(null), { times: 4 }), {});
  const record = (day: string, quantity: number) => run(s, staff, "service.record", undefined, { horseId: "barq", serviceId: "walk", quantity, date: day, expectedUnitPrice: 100 }, day + "T12:00:00Z");
  s = record("2026-11-02", 2);
  s = run(s, admin, "service.save", "walk", { kind: "horse", name: "تمشية", billing: "per_use", unit: "time", price: 100, schedule: PLAN, inRegistration: true, active: true }, "2026-11-02T13:00:00Z");
  assert.throws(() => record("2026-11-03", 3), /اكتمل عدد مرات الخدمة/);
  s = run(s, admin, "horse.services.save", "barq", { services: [{ serviceId: "walk", price: 100, applySchedule: true, days: [1] }] }, "2026-11-02T13:00:00Z");
  s = until(s, "2026-11-30");
  assert.deepEqual([monthTimes(s.horses[0], "walk", "2026-11"), serviceRevenue(s.horses[0], "2026-11")], [4, 400]);
});
test("طلب إيواء بخدمة وعددها: يصل إلى الخيل، ويبقى ولو أُزيلت الخدمة من عرض ثم أُعيدت", () => {
  const ask = run(stable(), fahd, "request.create", undefined, { horseName: "نسيم", age: "5", requestType: "boarding", services: ["walk"], serviceTimes: { walk: 3 } }), id = ask.registrationRequests[0].id;
  assert.throws(() => run(stable(), fahd, "request.create", undefined, { horseName: "نسيم", age: "5", requestType: "boarding", services: ["walk"], serviceTimes: { walk: 13 } }), /عدد المرات أكثر/);
  const offer = (services: Row[]) => run(ask, staff, "request.review", id, { status: "awaiting_owner_approval", boardingFee: 0, services });
  assert.throws(() => offer([{ serviceId: "walk", price: 100, days: [5] } as any]), /من أيام الخدمة/);
  let s = offer([{ serviceId: "walk", price: 100, days: [3], times: 9 } as any]);
  s = run(s, fahd, "request.accept", id, { expectedOffer: 1, expectedDay: "2026-11-01" });
  const horse = until(s, "2026-11-30").horses.find((h) => h.name === "نسيم")!;
  assert.deepEqual(horse.serviceCharges.map((c: Row) => c.scheduledFor), ["2026-11-04", "2026-11-11", "2026-11-18"]);
  assert.equal(serviceRevenue(horse, "2026-11"), 300);
});
test("الشاشة: مالك الخيل يختار من القائمة ويشوف أعلى مبلغ، والإسطبل يشوف العدد والأيام المقترحة", async () => {
  const state = stable(), sent: any[] = [];
  const form = screen(AddServiceRequest, { state, actor: fahd, act: async (_a: string, _id?: string, data?: any) => { sent.push(data); return true; } });
  await form.press("طلب إضافة خدمة");
  assert.doesNotMatch(form.text(), /التكرار المطلوب/);
  await form.press("إرسال الطلب");
  assert.equal(sent.length, 0, "لا يُرسل قبل اختيار العدد");
  await form.fill(/^كم مرة في الشهر؟/, "3");
  assert.match(form.text(), /300\.00 ر\.س في الشهر على الأكثر، ويُحتسب ما تم منها فقط/);
  await form.press("إرسال الطلب");
  assert.equal(sent[0].times, 3);
  const s = ask(state);
  const card = screen(ServiceRequestCard, { request: s.registrationRequests.at(-1)!, actor: staff, act: async () => true, ask: () => {}, horse: s.horses[0] });
  assert.match(card.text(), /3 مرات في الشهر/); assert.match(card.text(), /أيام الخدمة لهذا الخيل/);
  assert.doesNotMatch(card.text(), /الجمعة/, "أيام الخدمة وحدها");
  // وخدمة بلا جدول لها الوعد نفسه: الحد على التسجيل اليدوي كذلك.
  const open = screen(AddServiceRequest, { state: stable(null), actor: fahd, act: async () => true });
  await open.press("طلب إضافة خدمة"); await open.fill(/^كم مرة في الشهر؟/, "2");
  assert.match(open.text(), /200\.00 ر\.س في الشهر على الأكثر، ويُحتسب ما تم منها فقط/);
});
test("الشاشة، بطاقة الخيل: العدد المتفق عليه ينقص ولا يزيد، وأيام الخيل تبقى كما هي مع تغييره", async () => {
  const s = until(approve(ask(stable()), { days: [3] }), "2026-11-01"), sent: any[] = [];
  const panel = screen(HorseServicesPanel, { state: s, horse: s.horses[0], actor: admin, act: async (_a: string, _id?: string, data?: any) => { sent.push(data); return true; } });
  assert.match(panel.text(), /3 مرات في الشهر، تم منها 0 هذا الشهر/);
  await panel.press("تعديل الخدمات والأسعار");
  assert.doesNotMatch(panel.text(), /كل مواعيد الخدمة|4 مرات/);
  await panel.fill(/^كم مرة في الشهر؟/, "2"); await panel.press("حفظ");
  assert.deepEqual(sent[0].services, [{ serviceId: "walk", price: 100, times: 2, days: [3] }]);
});
test("الشاشة، خدمات اليوم: موعد «لم تتم» اكتمل عدد شهره لا زر تصحيح له، وغيره له زره", () => {
  let s = until(approve(ask(stable())), "2026-11-10");
  s = run(s, admin, "service.performance", "barq", { chargeId: "schedule_walk_2026-11-09", decision: "skip", version: 0, reason: "مطر" }, "2026-11-10T12:00:00Z");
  const buttons = (x: State) => screen(ServiceOccurrence, { horse: x.horses[0], record: x.horses[0].serviceCharges.find((c: Row) => c.scheduledFor === "2026-11-09"), act: async () => true, role: "admin", busy: false });
  assert.deepEqual(buttons(s).buttons(), ["تصحيح"]);
  const full = until(s, "2026-11-30"), shown = buttons(full);
  assert.deepEqual(shown.buttons(), []); assert.match(shown.text(), /اكتمل عدد مرات الخدمة لهذا الشهر/);
  assert.equal(maxDone(full.horses[0], full.horses[0].serviceCharges.find((c: Row) => c.scheduledFor === "2026-11-16")), 1);
});
