// إسطبلي (T-157): مصروف على خيلين (D-021 بند 7 و10)، وبطاقة الحجز ونموذجه، ونصوص مراجعة الدفعة 2ب (5 إلى 8). الأرقام من المواصفة.
import { screen } from "./screen";
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { fresh } from "./ownership";
import { applyCommand, emptyState, visibleState, type Actor, type Row, type State } from "../functions/src/domain";
import { horseAccount } from "../functions/src/accounts";
import { transferredAccountId } from "../functions/src/owner-transfer";
import { bookingPolicy } from "../functions/src/services";
import { expenseOwners, expensePreviousOwners, expenseSplitProblem } from "../src/app-rules";
mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-16T12:00:00Z") });
const { StaffBookingRow, BookingFlow, MyBookings, HorseServicesPanel } = await import("../src/services-ui") as any;
const N = "najma_horse", R = "rih_horse", admin: Actor = { uid: "admin", role: "admin", displayName: "المدير" }, NAMES: Record<string, string> = { fahd: "فهد", saad: "سعد", nasser: "ناصر" };
let n = 0;
const run = (s: State, action: string, data: any, day: string, id?: string, requestId = `forms_req_${++n}`) => applyCommand(s, admin, { action, id, requestId, data: fresh(s, data) }, day.length > 10 ? day : day + "T09:00:00.000Z");
const horse = (s: State, id: string) => s.horses.find((h) => h.id === id)!;
const terms = (name: string, ownerId: string, more = {}) => ({ name, ownerId, status: "boarding", entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: 0, billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...more });
const start = () => run(run({ ...emptyState(), owners: Object.entries(NAMES).map(([id, displayName]) => ({ id, displayName })) as Row[] } as State, "horse.save", terms("نجمة", "fahd"), "2026-12-01", undefined, N), "horse.save", terms("ريح", "fahd"), "2026-12-01T09:01:00.000Z", undefined, R);
const sell = (s: State, id: string, to: string, ownerTransfer: string | undefined, day: string) => run(s, "horse.save", terms(horse(s, id).name, to, { dueDate: horse(s, id).dueDate, ...(ownerTransfer ? { ownerTransfer } : {}) }), day, id);
const spend = (s: State, day: string, now: string, horseIds: string[], more: any = {}, id?: string) => run(s, "expense.save", { name: "علاج", cost: 100, frequency: "once", expenseKind: "operating", expenseCategory: "other", chargedTo: "owner", allocationScope: "selected", horseIds, incurredAt: day, ...more }, now, id);
const on = (s: State, id: string) => Object.fromEntries(Object.keys(NAMES).map((o) => [o, horseAccount(s, horse(s, id), "2026-12-20", undefined, o).charged]).filter(([, x]) => x));
/** ما يرسله نموذج التعديل كما يفتحه App (expenseFormOf). */
const edit = (s: State, change: any, now = "2026-12-16") => { const e = s.expenses[0], v: any = { ...e, countedAt: e.incurredAt, billedOwner: e.billedOwner || "current", expenseKind: "owner_charge", ...change }, asked = expensePreviousOwners(s, v), { countedAt: _c, ...d } = v;
  return { asked: asked.length, problem: expenseSplitProblem(s, v), holder: expenseOwners(s, v, e)?.holder, save: () => run(s, "expense.save", { ...d, expenseKind: "operating", chargedTo: "owner", billedOwner: asked.length ? (d.billedOwner === "current" ? "current" : "previous") : "" }, now, e.id) }; };
/** نجمة بيعت لسعد يوم 8، ويوم 10 سُجّل علاج 100 بتاريخ 5 على نجمة وريح باختيار «المالك في تاريخ المصروف»: 50 و50 على فهد. */
const forgotten = () => spend(sell(start(), N, "saad", "move", "2026-12-08"), "2026-12-05", "2026-12-10", [N, R], { billedOwner: "previous" });
for (const [choice, want] of [["move", { najma: { fahd: 60 }, rih: { nasser: 60 } }], ["keep", { najma: { fahd: 60 }, rih: { fahd: 60 } }]] as const)
  test(`مصروف على خيلين ثم بيع ريح «${choice}» ثم تصحيح 100 إلى 120: كل حصة على من هي عليه، والسؤال لا يطلع`, () => {
    const s = sell(forgotten(), R, "nasser", choice, "2026-12-15"), fix = edit(s, { cost: 120 }), after = fix.save();
    assert.deepEqual([fix.asked, fix.problem], [0, ""]); assert.deepEqual([on(after, N), on(after, R)], [want.najma, want.rih]);
    const named = edit(s, { name: "علاج بيطري" }).save(); assert.deepEqual([on(named, N), on(named, R)], [on(s, N), on(s, R)], "تغيير الاسم وحده");
    assert.equal(fix.holder, choice === "move" ? "فهد وناصر" : "فهد");
  });
test("120 على ريح ونجمة، ريح من فهد لناصر، والاختيار «السابق»: فهد 60 عن ريح، ونجمة 60 على مالكها", () => {
  const s = sell(sell(start(), N, "saad", undefined, "2026-12-02"), R, "nasser", "move", "2026-12-12"), after = spend(s, "2026-12-10", "2026-12-16", [R, N], { cost: 120, billedOwner: "previous" });
  assert.deepEqual([on(after, R), on(after, N)], [{ fahd: 60 }, { saad: 60 }]);
});
test("أكثر من خيل له مالك سابق في تاريخه: رفض عند التسجيل، ولو اختير الحالي؛ وتعديل التاريخ أو الخيل على مصروف لأكثر من خيل ولأحدها سابق: رفض. والنموذج يقولها قبل الحفظ", () => {
  const both = sell(sell(start(), N, "saad", "move", "2026-12-08"), R, "nasser", "move", "2026-12-09"), SPLIT = /سجّل لكل خيل مصروفًا مستقلًا/;
  for (const billedOwner of ["previous", "current"]) assert.throws(() => spend(both, "2026-12-05", "2026-12-16", [N, R], { billedOwner }), SPLIT);
  assert.match(expenseSplitProblem(both, { expenseKind: "owner_charge", horseIds: [N, R], incurredAt: "2026-12-05" }), SPLIT); assert.equal(expenseSplitProblem(both, { expenseKind: "owner_charge", horseIds: [N, R], incurredAt: "2026-12-10" }), "");
  const s = forgotten();
  for (const change of [{ incurredAt: "2026-12-06" }, { horseIds: [N] }]) { const fix = edit(s, change); assert.match(fix.problem, SPLIT); assert.equal(fix.asked, 0); assert.throws(fix.save, SPLIT); }
  const free = spend(start(), "2026-12-05", "2026-12-10", [N, R]), moved = edit(free, { incurredAt: "2026-12-06", cost: 120 }); assert.equal(moved.problem, ""); assert.deepEqual(on(moved.save(), N), { fahd: 60 }, "بلا مالك سابق: كما كان");
});
test("6: بيع «يبقى» ثم تصحيح اسم المصروف: فهد يقرأ الاسم الجديد في كشفه المحفوظ، وسعد لا يراه؛ و«ينتقل»: محايد لسعد", () => {
  const base = spend(start(), "2026-12-05", "2026-12-05", [N]), kept = edit(sell(base, N, "saad", "keep", "2026-12-15"), { name: "علاج بيطري" }).save();
  const record = (s: State, who: string) => JSON.stringify(s.activities.find((x) => x.id === transferredAccountId(horse(s, N).id, who)) || s.activities.find((x) => x.action === "horse.transfer.account" && x.ownerId === who) || {});
  assert.match(record(kept, "fahd"), /علاج بيطري/); assert.doesNotMatch(record(kept, "fahd"), /قبل انتقاله إليك/); assert.doesNotMatch(JSON.stringify(visibleState(kept, { uid: "u", role: "owner", displayName: "سعد", ownerRecordId: "saad" })), /علاج بيطري/);
  const moved = edit(sell(base, N, "saad", "move", "2026-12-15"), { name: "علاج بيطري" }).save(), seen = JSON.stringify(visibleState(moved, { uid: "u", role: "owner", displayName: "سعد", ownerRecordId: "saad" }));
  assert.doesNotMatch(seen, /علاج بيطري/); assert.match(seen, /مصروف على الخيل قبل انتقاله إليك/);
});

const RIDE = { kind: "booking", name: "ركوب", description: "", visitorPrice: 150, ownerPrice: 200, ownerFree: false, duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "14:00", to: "20:00", capacity: 9, policy: { freeHours: 12, noShow: "full", percent: 0 } };
const book = (s: State, date: string, id = N) => run(s, "booking.create", { who: "owner", horseId: id, serviceId: "ride_service", date, time: "15:00", acceptPolicy: true, expectedPrice: 200, expectedPolicy: bookingPolicy(RIDE as any, 200, "owner").text }, "2026-12-03");
const rides = () => run(start(), "service.save", RIDE, "2026-12-02", undefined, "ride_service");
function opened(component: any, props: Record<string, any>) {
  const sent: any[] = [], live: Record<string, any> = { act: async (action: string, id?: string, data?: any) => { sent.push([action, id, data]); return true; }, ...props }, view: any = screen(component, live);
  return { ...view, sent, show: async (next: Record<string, any>) => { Object.assign(live, next); await view.settle(); await view.settle(); } };
}
const NOTICE = /انتقل الخيل إلى مالك آخر/, CHANGED = /تغيّر هذا الحجز بعد فتحه/;
const row = (s: State, extra = {}) => ({ b: s.bookings[0], state: s, role: "admin", stableName: "س", ...extra });
test("5: حجز فهد الفائت بعد بيع «ينتقل»: تأكيد «لم يحضر» و«حضر» يقول إن المبلغ على سعد، كما يُحفظ", async () => {
  const s = sell(book(rides(), "2026-12-14"), N, "saad", "move", "2026-12-15"), card = opened(StaffBookingRow, row(s));
  await card.press("لم يحضر"); assert.match(card.text(), /«لم يحضر» على فهد، وتُحتسب الرسوم 200\.00 ر\.س على سعد بعد نقل ملكية الخيل/); await card.press("تراجع");
  await card.press("حضر"); assert.match(card.text(), /«حضر» على فهد، ويُحتسب سعر الجلسة 200\.00 ر\.س على سعد بعد نقل ملكية الخيل/);
  assert.deepEqual(on(run(s, "booking.attendance", { attended: false }, "2026-12-16", s.bookings[0].id), N), { saad: 200 });
  const kept = sell(book(rides(), "2026-12-14"), N, "saad", "keep", "2026-12-15"), same = opened(StaffBookingRow, row(kept)); await same.press("لم يحضر"); assert.match(same.text(), /رسوم عدم حضور 200\.00 ر\.س إلى كشف حساب «نجمة»/);
  assert.deepEqual(on(run(kept, "booking.attendance", { attended: false }, "2026-12-16", kept.bookings[0].id), N), { fahd: 200 });
});
test("7: حضور انتقل مبلغه ثم أُلغي: السبب للفريق في بطاقة الخيل، ولسعد «أُلغي تسجيل الحضور»، ولا سطر فارغ", () => {
  const base = book(rides(), "2026-12-15"), id = base.bookings[0].id;
  let s = run(base, "booking.attendance", { attended: true }, "2026-12-15T13:00:00.000Z", id); s = sell(s, N, "saad", "move", "2026-12-15T14:00:00.000Z"); s = run(s, "booking.fee.waive", { reason: "خطأ", undo: true }, "2026-12-16", id);
  assert.match(opened(HorseServicesPanel, { horse: horse(s, N), state: s, actor: admin }).text(), /أُلغي تسجيل الحضور: خطأ/);
  const actor: Actor = { uid: "u", role: "owner", displayName: "سعد", ownerRecordId: "saad" }, mine = visibleState(s, actor), page = opened(HorseServicesPanel, { horse: horse(mine, N), state: mine, actor }).text();
  if (/200\.00/.test(page)) assert.match(page, /أُلغي تسجيل الحضور/); assert.doesNotMatch(page, /ملغاة:|خطأ/);
});
test("8: «حجوزاتي» عند فهد: رسوم انتقلت مع الخيل ليست عليه، و«يبقى» تبقى عليه", () => {
  for (const [choice, want, not] of [["move", /رسوم 200\.00 ر\.س: انتقل ما لم يُسدَّد منها مع الخيل/, /رسوم 200\.00 ر\.س(?!:)/], ["keep", /رسوم 200\.00 ر\.س/, /انتقل/]] as const) {
    const base = book(rides(), "2026-12-10"), s = sell(run(base, "booking.attendance", { attended: false }, "2026-12-11", base.bookings[0].id), N, "saad", choice, "2026-12-15"), mine = visibleState(s, { uid: "u", role: "owner", displayName: "فهد", ownerRecordId: "fahd" });
    assert.equal(mine.bookings[0].moneyMoved, choice === "move" ? true : undefined); assert.doesNotMatch(JSON.stringify(mine.bookings), /سعد|saad/);
    const page = opened(MyBookings, { state: mine }); assert.match(page.text(), want); assert.doesNotMatch(page.text(), not);
  }
  const base = book(rides(), "2026-12-14"), late = sell(base, N, "saad", "move", "2026-12-15"); assert.equal(run(late, "booking.attendance", { attended: false }, "2026-12-16", late.bookings[0].id).bookings[0].moneyMoved, true, "سُجّل بعد البيع");
});
test("بطاقة الحجز بلا بيع: حفظها ووصول بياناته قبل رده لا يقول «انتقل الخيل»، وتغيّر الحجز من جهاز آخر له نصه ولا يمسح السبب", async () => {
  const s = book(rides(), "2026-12-14"), id = s.bookings[0].id;
  for (const [button, confirm, after] of [["لم يحضر", "تسجيل عدم الحضور", run(s, "booking.attendance", { attended: false }, "2026-12-16", id)], ["حضر", "تسجيل الحضور", run(s, "booking.attendance", { attended: true }, "2026-12-16", id)]] as const) {
    let card: any; const act = async () => { await card.show({ state: after, b: after.bookings[0] }); assert.doesNotMatch(card.text(), NOTICE); assert.doesNotMatch(card.text(), CHANGED); return true; };
    card = opened(StaffBookingRow, row(s, { act })); await card.press(button); await card.press(confirm); await card.show({}); assert.doesNotMatch(card.text(), NOTICE);
  }
  const next = book(rides(), "2026-12-20"), moved = run(next, "booking.move", { date: "2026-12-21", time: "16:00" }, "2026-12-16", next.bookings[0].id), card = opened(StaffBookingRow, row(next));
  await card.press("إلغاء"); await card.fill(/سبب الإلغاء/, "طلب فهد"); await card.show({ state: moved, b: moved.bookings[0] });
  assert.doesNotMatch(card.text(), NOTICE); assert.match(card.text(), CHANGED); assert.match(card.html(), /طلب فهد/);
  const sold = sell(next, N, "saad", "keep", "2026-12-16"); await card.show({ state: sold, b: sold.bookings[0] }); assert.match(card.text(), NOTICE); assert.doesNotMatch(card.html(), /طلب فهد/);
});
test("نموذج الحجز: اختيار خيل ثانٍ تثبيت جديد بلا تنبيه، وبيع الخيل المختار يُغلقه بالتنبيه، وبيع غيره لا يمسه", async () => {
  const s = sell(rides(), R, "saad", undefined, "2026-12-03"), flow = opened(BookingFlow, { state: s, actor: admin, mode: "staff" });
  const open = async () => { await flow.press("احجز موعدًا"); await flow.press("مالك خيل"); await flow.press(/^17:00/); };
  await open();
  await flow.fill(/^الخيل/, R); await flow.settle(); assert.doesNotMatch(flow.text(), NOTICE); assert.equal(flow.field(/^الخيل/).value, R);
  await flow.show({ state: sell(s, N, "saad", undefined, "2026-12-16") }); assert.doesNotMatch(flow.text(), NOTICE);
  await flow.check(/أُبلغ صاحب الحجز/); await flow.press(/^تأكيد الحجز/); assert.deepEqual([flow.sent[0][2].horseId, flow.sent[0][2].ownership], [R, { [R]: 1 }]);
  await open(); await flow.show({ state: sell(s, R, "nasser", undefined, "2026-12-16") }); assert.match(flow.text(), NOTICE); assert.equal(flow.sent.length, 1);
});
