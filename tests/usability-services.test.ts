// إسطبلي (سهولة الاستخدام، الخدمات والحجوزات): C-18 «تأكيد التنفيذ» بضغطة واحدة (P-023 وP-024)، وC-22 ما ينقص الحجز تحت خاناته (P-026)، وC-27 ترتيب «حجوزاتي» وسياستها، وC-28 سطر السداد للزائر.
import { screen } from "./screen";
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type Row, type State } from "../functions/src/domain";
import { agreedSchedule, recordDueServices } from "../functions/src/service-schedule";
import { ownBookingsOrder } from "../src/list-order";

// الخميس 24 ديسمبر، 12:00 ظهرًا في الرياض.
const DAY = "2026-12-24", NOW = DAY + "T09:00:00Z";
mock.timers.enable({ apis: ["Date"], now: new Date(NOW) });
const { ServiceDayPanel } = await import("../src/service-day");
const { bookingMissing } = await import("../src/service-rules");
const { BookingFlow, MyBookings, VisitorOwnAccount } = await import("../src/services-ui");

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" }, staff: Actor = { uid: "emp", role: "employee", displayName: "سالم" }, guest: Actor = { uid: "sara", role: "visitor", displayName: "سارة" };
/** «نجمة» وعليها «تمشية» مجدولة بـ50.00، وموعد اليوم 09:00 ينتظر تأكيد الفريق. */
function pendingWalk(billing = "per_use"): State {
  const s = emptyState();
  s.horses = [{ id: "najma", name: "نجمة", status: "boarding", ownerId: "fahd", ownerName: "فهد", entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: 0, paymentTiming: "end", feeding: [],
    services: [{ serviceId: "walk", name: "تمشية", billing, unit: "session", history: [{ month: "2026-12", price: 50 }], ...agreedSchedule({ mode: "confirm", days: [4], time: "09:00" }, DAY + "T05:00:00Z") }] }];
  recordDueServices(s, NOW);
  return s;
}
let seq = 0;
/** «خدمات اليوم» والخادم خلفها: كل أمر يمر بقواعده، والشاشة تُرسم بما حُفظ. */
function serviceDay(state: State, actor = staff) {
  const sent: any[] = [], props = { state, role: actor.role, act: async (action: string, id?: string, data?: Record<string, any>) => {
    sent.push(data);
    props.state = applyCommand(props.state, actor, { action, id, requestId: "request_" + ++seq, data }, NOW);
    return true;
  } };
  return Object.assign(screen(ServiceDayPanel, props), { sent, record: () => props.state.horses[0].serviceCharges[0] as Row, state: () => props.state });
}

test("C-18: خدمة تمت مرة واحدة: «تأكيد التنفيذ» ضغطة واحدة، بلا خانة سبب ولا «حفظ التنفيذ»، للموظف ومالك الإسطبل", async () => {
  for (const actor of [staff, admin]) {
    const day = serviceDay(pendingWalk(), actor);
    assert.doesNotMatch(day.text(), /سبب التعديل|حفظ التنفيذ/);
    await day.press("تأكيد التنفيذ");
    assert.deepEqual(day.sent, [{ chargeId: "schedule_walk_" + DAY, version: 0, decision: "done", quantity: 1, reason: "", ownership: { najma: 0 } }]);
    assert.deepEqual([day.record().pending, day.record().quantity, day.record().amount], [false, 1, 50]);
    assert.match(day.text(), /تمت · أكّدها الفريق/);
  }
  const monthly = serviceDay(pendingWalk("monthly"));
  assert.deepEqual(monthly.buttons(), ["تأكيد التنفيذ", "لم تتم"], "الشهرية بلا عدد مرات");
  await monthly.press("تأكيد التنفيذ");
  assert.equal(monthly.record().pending, false);
});
test("C-18: أكثر من مرة: «عدد المرات» يُعدَّل قبل التأكيد، والتأكيد بالزر نفسه", async () => {
  const day = serviceDay(pendingWalk());
  await day.press("عدد المرات: 1");
  await day.fill("عدد المرات", "2");
  assert.doesNotMatch(day.text(), /سبب التعديل/);
  await day.press("تأكيد التنفيذ");
  assert.deepEqual([day.record().quantity, day.record().amount], [2, 100]);
  // الخانة الفارغة لا تُرسل (المتصفح يطلبها).
  const empty = serviceDay(pendingWalk());
  await empty.press("عدد المرات: 1");
  await empty.fill("عدد المرات", "");
  await empty.press("تأكيد التنفيذ");
  assert.equal(empty.sent.length, 0);
});
test("C-18: «لم تتم» وتصحيح قرار سابق يطلبان السبب قبل الحفظ، والخادم يرفضهما بدونه", async () => {
  const day = serviceDay(pendingWalk(), admin);
  await day.press("لم تتم");
  await day.press("حفظ التنفيذ");
  assert.equal(day.sent.length, 0, "بلا سبب لا يُرسل");
  await day.fill("سبب التعديل", "الخيل مريض");
  await day.press("حفظ التنفيذ");
  assert.deepEqual([day.record().cancelled, day.record().amount, day.record().reason], [true, 0, "الخيل مريض"]);
  // قرار مسجّل يُصحَّح: عدد المرات والسبب معًا.
  await day.press("تصحيح");
  await day.fill("عدد المرات", "2");
  await day.press("حفظ التنفيذ");
  assert.equal(day.sent.length, 1, "التصحيح بلا سبب لا يُرسل");
  await day.fill("سبب التعديل", "نُفّذت بعد العصر");
  await day.press("حفظ التنفيذ");
  assert.deepEqual([day.record().cancelled, day.record().quantity, day.record().amount], [false, 2, 100]);
  for (const decision of ["skip", "done"])
    assert.throws(() => applyCommand(day.state(), admin, { action: "service.performance", id: "najma", requestId: "no_reason_" + decision, data: { chargeId: day.record().id, version: day.record().version, decision, quantity: 1, reason: "" } }, NOW), /سبب التصحيح/);
});
test("C-18: سبب كُتب لـ«لم تتم» ثم «رجوع» لا يُرسل مع «تأكيد التنفيذ»", async () => {
  const day = serviceDay(pendingWalk());
  await day.press("لم تتم");
  await day.fill("سبب التعديل", "الخيل مريض");
  await day.press("رجوع");
  await day.press("تأكيد التنفيذ");
  assert.deepEqual([day.sent[0].decision, day.sent[0].reason], ["done", ""]);
});

test("C-18: «رجوع» من التصحيح أو من عدد المرات يعيد المحفوظ، ولا يبقى رقم أو سبب لم يُحفظ", async () => {
  const day = serviceDay(pendingWalk(), admin);
  await day.press("عدد المرات: 1"); await day.fill("عدد المرات", ""); await day.press("رجوع");
  await day.press("تأكيد التنفيذ"); assert.equal(day.record().amount, 50);
  await day.press("تصحيح"); await day.fill("عدد المرات", "3"); await day.fill("سبب التعديل", "خطأ"); await day.press("رجوع"); await day.press("تصحيح");
  assert.deepEqual([day.field("عدد المرات").value, day.field("سبب التعديل").value], ["1", ""]);
});

test("C-18: أثناء الحفظ تنتظر أزرار كل البطاقات، وبعده تظهر النتيجة فورًا بلا أزرار حتى تصل البيانات", async () => {
  const one = pendingWalk(), s = { ...one, horses: [one.horses[0], { ...structuredClone(one.horses[0]), id: "barq", name: "برق" }] } as State;
  let finish: (ok: boolean) => void = () => {}, sent = 0;
  const day = screen(ServiceDayPanel, { state: s, role: "employee", act: () => { sent++; return new Promise<boolean>((done) => { finish = done; }); } });
  await day.press("تأكيد التنفيذ", 0);
  assert.deepEqual([0, 1].map((nth) => day.button("تأكيد التنفيذ", nth).disabled), [true, true], "كانت ضغطة البطاقة الثانية تضيع بلا أثر");
  finish(false);
  await day.settle();
  await day.press("عدد المرات: 1", 1);
  assert.deepEqual(day.buttons(), ["عدد المرات: 1", "تأكيد التنفيذ", "لم تتم", "تأكيد التنفيذ", "لم تتم", "رجوع"], "رُفض: البطاقة كما كانت وأزرارها تعمل");
  await day.press("تأكيد التنفيذ", 0);
  finish(true);
  await day.settle();
  await day.press("لم تتم", 0);
  // حُفظت الأولى والبيانات لم تصل: نتيجتها بلا أزرار، والضغطة وقعت على الثانية.
  assert.match(day.text(), /نجمة 09:00 · تمت · أكّدها الفريق ب?\s?تمشية · برق 09:00 · تنتظر التأكيد سبب التعديل/);
  assert.equal(sent, 2);
});

/** «جولة» كل يوم 16:00 و17:00، بـ100.00 للزائر. */
const tour = (extra: Row | object = {}): State => ({ ...emptyState(), services: [{ id: "tour", kind: "booking", name: "جولة", active: true, visitorPrice: 100, ownerPrice: 0, ownerFree: true, days: [0, 1, 2, 3, 4, 5, 6],
  from: "16:00", to: "18:00", duration: 60, breakMinutes: 0, capacity: 2, policy: { freeHours: 12, noShow: "full", percent: 50 }, ...extra }] }) as State;
function booking(mode: "visitor" | "staff", state = tour()) {
  const sent: any[] = [];
  return Object.assign(screen(BookingFlow, { state, actor: mode === "staff" ? staff : guest, mode, act: async (action: string, _id?: string, data?: Record<string, any>) => { sent.push([action, data]); return true; } }), { sent });
}
test("C-22: زر الزائر «إرسال طلب الحجز» الباهت يقول ما ينقصه، ويزول السطر حين يكتمل", async () => {
  const view = booking("visitor");
  await view.press("احجز موعدًا");
  await view.press(/^16:00/);
  assert.match(view.text(), /لإرسال الطلب أكمل: الموافقة على السياسة إرسال طلب الحجز/);
  assert.equal(view.button(/^إرسال طلب الحجز/).disabled, true);
  assert.match(view.html(), /id="booking-missing"[^>]*>لإرسال الطلب.*<button[^>]*aria-describedby="booking-missing"/s, "وقارئ الشاشة يقرأ السبب مع الزر");
  await view.check("اطّلعت على السياسة وأوافق عليها");
  assert.doesNotMatch(view.text(), /أكمل:/);
  await view.press(/^إرسال طلب الحجز/);
  assert.deepEqual([view.sent[0][0], view.sent[0][1].date, view.sent[0][1].time], ["booking.create", DAY, "16:00"]);
});
test("C-22: حجز الفريق لزائر جديد يقول الناقص من الاسم والجوال والموافقة، بلفظ «تأكيد الحجز»", async () => {
  const view = booking("staff");
  await view.press("احجز موعدًا");
  await view.press(/^17:00/);
  assert.match(view.text(), /لتأكيد الحجز أكمل: اسم الزائر، الجوال، الموافقة على السياسة تأكيد الحجز/);
  await view.fill("اسم الزائر", "خالد");
  await view.check("أُبلغ صاحب الحجز بالسياسة ووافق عليها");
  assert.match(view.text(), /لتأكيد الحجز أكمل: الجوال تأكيد الحجز/);
  await view.fill("الجوال", "0551234567");
  assert.doesNotMatch(view.text(), /أكمل:/);
  await view.press(/^تأكيد الحجز/);
  assert.deepEqual([view.sent[0][1].visitorName, view.sent[0][1].visitorPhone], ["خالد", "0551234567"]);
});
test("C-22: الناقص باسم ما يؤشّر عليه: شروط الزيارة لحالها، والحجز المجاني «الشروط»، وموعد امتلأ والنموذج مفتوح", () => {
  const ready = { slotOpen: true, who: "visitor" as const, staff: false, free: false, accepted: true, termsReady: true, horse: "", guest: { visitorId: "", visitorName: "", visitorPhone: "" } };
  assert.deepEqual(bookingMissing(ready), []);
  assert.deepEqual(bookingMissing({ ...ready, accepted: false, termsReady: false }), ["الموافقة على السياسة", "شروط وأحكام الزيارة والحجز"]);
  assert.deepEqual(bookingMissing({ ...ready, free: true, accepted: false, termsReady: false }), ["الموافقة على الشروط", "شروط وأحكام الزيارة والحجز"]);
  assert.deepEqual(bookingMissing({ ...ready, slotOpen: false }), ["المواعيد المتاحة"]);
  // الفريق: زائر مسجّل بلا اسم ولا جوال، وخيل مالك.
  assert.deepEqual([bookingMissing({ ...ready, staff: true, guest: { ...ready.guest, visitorId: "sara" } }), bookingMissing({ ...ready, staff: true }), bookingMissing({ ...ready, staff: true, who: "owner" }), bookingMissing({ ...ready, staff: true, who: "owner", horse: "najma" })],
    [[], ["اسم الزائر", "الجوال"], ["الخيل"], []]);
});

const visit = (id: string, date: string, time: string, status: string): Row => ({ id, who: "visitor", visitorId: "sara", serviceName: id, date, time, status, price: 100,
  policy: { freeHours: 12, noShow: "full", percent: 50, text: "الإلغاء مجاني قبل الموعد بـ 12 ساعة." } });
test("C-27: «حجوزاتي»: القادم من الأقرب، ثم ما مضى بالأحدث، والملغي والمرفوض تحتهما", () => {
  const rows = [visit("حضر قبل أربعة أيام", "2026-12-20", "17:00", "attended"), visit("بعد أسبوع", "2026-12-31", "10:00", "pending"), visit("ملغى", "2026-12-26", "10:00", "cancelled"), visit("بعد يومين", "2026-12-26", "17:00", "confirmed"),
    visit("اليوم وفات", DAY, "08:00", "confirmed"), visit("الليلة", DAY, "20:00", "confirmed"), visit("لم يحضر قبل يومين", "2026-12-22", "17:00", "no_show"), visit("مرفوض", "2026-12-28", "10:00", "rejected")];
  assert.deepEqual(ownBookingsOrder(rows).map((b) => b.id), ["الليلة", "بعد يومين", "بعد أسبوع", "اليوم وفات", "لم يحضر قبل يومين", "حضر قبل أربعة أيام", "مرفوض", "ملغى"]);
  assert.equal(rows[0].id, "حضر قبل أربعة أيام", "القائمة الأصلية كما هي");
});
test("C-27: نص السياسة للحجز القادم وحده: لا يتكرر في الماضي والملغى", () => {
  const show = (...bookings: Row[]) => screen(MyBookings, { state: { ...emptyState(), bookings } as State, act: async () => true }).text();
  assert.match(show(visit("جولة", "2026-12-26", "17:00", "confirmed")), /السياسة: الإلغاء مجاني قبل الموعد/);
  assert.match(show({ ...visit("جولة", "2026-12-26", "17:00", "pending"), price: 0, policy: undefined }), /حجز مجاني بلا رسوم|حجز مجاني/);
  for (const past of [visit("جولة", "2026-12-20", "17:00", "attended"), visit("جولة", DAY, "08:00", "confirmed"), visit("جولة", "2026-12-26", "17:00", "cancelled"), visit("جولة", "2026-12-22", "17:00", "no_show")])
    assert.doesNotMatch(show(past), /السياسة|الإلغاء مجاني/, past.status);
});

test("C-28: «يُسدّد المبلغ في الإسطبل» لمن عليه مبلغ، لا تحت 0.00", () => {
  const account = (amount: number) => screen(VisitorOwnAccount, { actor: guest, state: { ...emptyState(), visitorAccounts: [{ id: "sara", visitorId: "sara", displayName: "سارة", payments: [],
    charges: amount ? [{ id: "c", name: "جولة", kind: "booking", amount, date: "2026-12-20" }] : [] }] } as State }).text();
  assert.match(account(0), /المبلغ المستحق 0\.00 ر\.س/);
  assert.doesNotMatch(account(0), /يُسدّد المبلغ في الإسطبل/);
  assert.match(account(100), /المبلغ المستحق 100\.00 ر\.س يُسدّد المبلغ في الإسطبل/);
});
