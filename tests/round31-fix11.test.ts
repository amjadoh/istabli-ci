// إسطبلي (الجولة ٣١، الإصلاح الحادي عشر): أحكام المنسق على الدورة الثامنة (round31-review-pass8 وround31-codex-pass8): ١ د٨-ع١ (حلّ الموعد
// إسطبلي (D-021، ٢١ ديسمبر): تغيير مالك خيل عليه مبلغ أو حجز صار يطلب اختيار مالك الإسطبل؛ الاختبار يرسل «move» (المبلغ ينتقل)، وهو السلوك اللي يتأكد منه.
// داخل قاعدة الموظف)، ٢ د٨-ع٢ / Cx٨-١ (المالك السابق لا يلغي ولا ينقل)، ٣ Cx٨-٤ (التأكيد يعيد شروط الخيل). التفاصيل في dl/r31-report.md.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emptyState, visibleState, type Actor, type Row, type State } from "../functions/src/domain";
import { applyNow as applyCommand } from "./ownership";
import { applyBeforeC39 } from "./round32-s-legacy-owner-booking";
import { horseAccount } from "../functions/src/accounts";
import { bookingPolicy } from "../functions/src/services";
import { needs } from "../functions/src/operate-needs";
import { BOOKING_HORSE_NOT_YOURS, BOOKING_OWNER_CHANGED, bookingConfirmProblem, bookingHorseProblem, bookingOwnerChanged } from "../functions/src/service-commands";
import { describeServerMessage, renderServerMessage } from "../functions/src/server-messages";
import { horseFormCheck } from "../src/billing-start";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const deputy: Actor = { uid: "deputy", role: "admin", displayName: "نائب مالك الإسطبل" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const fahad: Actor = { uid: "u_fahad", role: "owner", displayName: "فهد", ownerRecordId: "fahad" };
const fahadAgent: Actor = { uid: "u_fahad_agent", role: "viewer", displayName: "وكيل فهد", ownerRecordId: "fahad" };
const saad: Actor = { uid: "u_saad", role: "owner", displayName: "سعد", ownerRecordId: "saad" };
const at = (day: string) => day + "T09:00:00Z";
const H = "f11_horse";
const seen = (label: string, value: unknown) => console.log(`[r31-f11] ${label}: ${JSON.stringify(value)}`);
const stable = () => Object.assign(emptyState(), { owners: [{ id: "fahad", displayName: "فهد" }, { id: "saad", displayName: "سعد" }] }) as State;
const horseData = (data: Record<string, unknown> = {}) => ({ name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-12-01",
  dueDate: "2026-12-01", boardingFee: 600, billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...data });
const add = (s: State, data: Record<string, unknown>, day: string, actor = admin, requestId = H) =>
  applyCommand(s, actor, { action: "horse.save", requestId, data: horseData(data) }, at(day));
const horse = (s: State, id = H) => s.horses.find((x) => x.id === id)!;
let seq = 0;
const rid = (p: string) => `f11_${p}_${++seq}`;
const values = (s: State, data: Record<string, unknown>) => {
  const { boardingHistory: _h, accountCycles: _c, priorBoarding: _p, openingBalance: _o, ...h } = horse(s) as Row;
  return { ...h, ...data };
};
const edit = (s: State, data: Record<string, unknown>, day: string, actor = admin) =>
  applyCommand(s, actor, { action: "horse.save", id: H, requestId: rid("edit"), data: values(s, data) }, at(day));
const result = (fn: () => State) => { try { fn(); return "قُبل"; } catch (e) { return (e as Error).message; } };
const recorded = (amount: string) => `هذا التعديل يغيّر مبلغًا مسجّلًا في كشف الحساب (${amount} ر.س). اطلب من مالك الإسطبل أو نائبه إجراءه.`;
const claim = (s: State, owner: string, day: string) => Math.round(s.horses.filter((h) => h.ownerId === owner)
  .reduce((n, h) => n + horseAccount(s, h, day, "2027-01-31").items.reduce((m, i) => m + i.remaining, 0), 0) * 100) / 100;
let n = 0;
// إسطبلي (الجولة ٣٢، C-39، الصف 177): مالك الخيل لا ينشئ حجزًا بعد الآن؛ طلباته في هذه الاختبارات حجوزات سابقة تُبنى كما كان يحفظها
// الخادم (applyBeforeC39 في round32-s-legacy-owner-booking.ts). بقية الأوامر كما هي.
const run = (s: State, a: Actor, action: string, data: Record<string, any> = {}, id?: string, now = "2026-12-10T09:00:00Z") =>
  applyBeforeC39(s, a, { action, requestId: `f11_b_${++n}`, id, data: action === "booking.create" && !("expectedPolicy" in data)
    ? { ...data, expectedPolicy: bookingPolicy(s.services.find((x) => x.id === data.serviceId)!, Number(data.expectedPrice || 0), "owner").text } : data }, now);
const ride = { kind: "booking", name: "ركوب الخيل", description: "", visitorPrice: 150, ownerPrice: 150, ownerFree: false,
  duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "16:00", to: "20:00", capacity: 2, policy: { freeHours: 12, noShow: "percent", percent: 50 } };
const booked = (confirm: boolean, date = "2027-01-02") => {
  let s = add(stable(), { boardingFee: 0, dueDate: "2027-01-01" }, "2026-12-01");
  s = applyCommand(s, admin, { action: "service.save", requestId: "f11_svc_ride", data: ride }, at("2026-12-01"));
  s = run(s, fahad, "booking.create", { serviceId: "f11_svc_ride", horseId: H, date, time: "17:00", acceptPolicy: true, expectedPrice: 150 });
  const id = s.bookings[s.bookings.length - 1].id as string;
  if (confirm) s = run(s, admin, "booking.review", { decision: "confirm" }, id);
  return { s, id };
};

// ——— ١: حلّ الموعد داخل قاعدة الموظف ———

test("١ (د٨-ع١): الموظف لا ينقل بندًا من «حلّ موعده» إلى «لم يحل» ولا العكس (مبلغ البند)، في الخادم والنموذج؛ ومالك الإسطبل يحفظه", () => {
  const s = add(stable(), { paymentTiming: "start" }, "2026-12-01"); // ديسمبر 600 حلّ موعده يوم 1
  const later = { entryDate: "2026-12-31", dueDate: "2026-12-31" };
  const f = add(stable(), { paymentTiming: "start", entryDate: "2026-12-20", dueDate: "2026-12-20" }, "2026-12-01"); // لم يحل
  const earlier = { entryDate: "2026-12-02", dueDate: "2026-12-02" };
  const out = [result(() => edit(s, later, "2026-12-10", employee)), horseFormCheck(s, values(s, later), "2026-12-10", "employee").problem,
    result(() => edit(f, earlier, "2026-12-10", employee)), horseFormCheck(f, values(f, earlier), "2026-12-10", "employee").problem,
    result(() => edit(s, later, "2026-12-10")), result(() => edit(f, earlier, "2026-12-10", deputy))];
  seen("١ [حلّ ← لم يحل: الخادم، النموذج؛ لم يحل ← حلّ: الخادم، النموذج؛ مالك الإسطبل؛ نائبه]", out);
  assert.deepEqual(out, [recorded("600.00"), recorded("600.00"), recorded("600.00"), recorded("600.00"), "قُبل", "قُبل"]);
});

test("١: تغيّر الموعد في الجهة نفسها من اليوم يُقبل (1 ← 11 ديسمبر واليوم 20؛ و20 ← 25 ديسمبر واليوم 10)، والواجهة لا تعرض تحذيرًا بجانب الرفض", () => {
  const s = add(stable(), { paymentTiming: "start" }, "2026-12-01");
  const f = add(stable(), { paymentTiming: "start", entryDate: "2026-12-20", dueDate: "2026-12-20" }, "2026-12-01");
  const out = [result(() => edit(s, { entryDate: "2026-12-11", dueDate: "2026-12-11" }, "2026-12-20", employee)),
    result(() => edit(f, { entryDate: "2026-12-25", dueDate: "2026-12-25" }, "2026-12-10", employee)),
    result(() => edit(s, { name: "نجمة الشمال" }, "2026-12-10", employee))];
  seen("١ [الجهة نفسها: حلّ، لم يحل؛ الاسم]", out);
  assert.deepEqual(out, ["قُبل", "قُبل", "قُبل"]);
  // فحص النموذج يحمل التحذير ورقم الرفض نفسه (600)، والمكوّن يحجب التحذير مع الرفض.
  const check = horseFormCheck(s, values(s, { entryDate: "2026-12-31", dueDate: "2026-12-31" }), "2026-12-10", "employee");
  assert.ok(check.warning.includes("600") && check.problem.includes("600.00"));
  assert.ok(readFileSync("src/billing-start.tsx", "utf8").includes(`{!blocked && check.warning && check.warning.split("\\n")`));
});

// ——— ٢: المالك السابق لا يلغي ولا ينقل ———

test("٢ (د٨-ع٢ / Cx٨-١): بعد نقل الخيل يُرفض إلغاء المالك السابق ووكيله وتغيير موعده؛ والإدارة كما هي، ولا رسوم على سعد", () => {
  const { s, id } = booked(true);
  const moved = edit(s, { ownerId: "saad", ownerTransfer: "move" }, "2026-12-10");
  const late = "2027-01-02T09:00:00Z";
  const out = [result(() => run(moved, fahad, "booking.cancel", { expectedFee: 75 }, id, late)), result(() => run(moved, fahadAgent, "booking.cancel", { expectedFee: 75 }, id, late)),
    result(() => run(moved, fahad, "booking.cancel", {}, id)), result(() => run(moved, fahad, "booking.move", { date: "2027-01-03", time: "17:00" }, id)),
    result(() => run(moved, saad, "booking.cancel", {}, id))];
  // الإدارة: الإلغاء وتغيير الموعد كما كانا (الإلغاء من الإسطبل بلا رسوم).
  const staffCancel = run(moved, employee, "booking.cancel", { reason: "طلب الإسطبل" }, id, late);
  const staffMove = run(moved, admin, "booking.move", { date: "2027-01-03", time: "17:00" }, id);
  const deputyCancel = run(moved, deputy, "booking.cancel", {}, id);
  seen("٢ [فهد متأخر، وكيله، فهد مبكر، فهد ينقل، سعد؛ الإدارة]", [out, staffCancel.bookings.find((b) => b.id === id)!.status,
    staffMove.bookings.find((b) => b.id === id)!.date, deputyCancel.bookings.find((b) => b.id === id)!.status]);
  // إسطبلي (الجولة ٣٢، N-09، حكم المدير «الحجز يتبع الخيل»): الحجز المؤكد انتقل مع الخيل إلى سعد، فلم يعد حجز فهد ولا وكيله أصلًا
  // (ownsBooking)، ويلغيه سعد. كان: BOOKING_HORSE_NOT_YOURS ×4 لفهد ووكيله، و«يمكنك إلغاء حجوزاتك فقط» لسعد.
  assert.deepEqual(out, ["يمكنك إلغاء حجوزاتك فقط", "يمكنك إلغاء حجوزاتك فقط", "يمكنك إلغاء حجوزاتك فقط", "يمكنك تعديل حجوزاتك فقط", "قُبل"]);
  // والطلب المعلّق يبقى باسم فهد بعد النقل، فيُرفض إلغاؤه ونقله له ولوكيله بالرسالة نفسها كما كان.
  const pending = booked(false);
  const pendingMoved = edit(pending.s, { ownerId: "saad", ownerTransfer: "move" }, "2026-12-10");
  assert.deepEqual([result(() => run(pendingMoved, fahad, "booking.cancel", {}, pending.id)), result(() => run(pendingMoved, fahadAgent, "booking.cancel", {}, pending.id)),
    result(() => run(pendingMoved, fahad, "booking.move", { date: "2027-01-03", time: "17:00" }, pending.id))],
  [BOOKING_HORSE_NOT_YOURS, BOOKING_HORSE_NOT_YOURS, BOOKING_HORSE_NOT_YOURS]);
  assert.equal(staffCancel.bookings.find((b) => b.id === id)!.status, "cancelled");
  assert.equal(staffMove.bookings.find((b) => b.id === id)!.date, "2027-01-03");
  assert.equal(deputyCancel.bookings.find((b) => b.id === id)!.status, "cancelled");
  assert.deepEqual([claim(staffCancel, "fahad", "2027-01-02"), claim(staffCancel, "saad", "2027-01-02")], [0, 0]);
  assert.ok(needs["booking.cancel"].includes("horses") && needs["booking.move"].includes("horses"));
  assert.equal(renderServerMessage(describeServerMessage(BOOKING_HORSE_NOT_YOURS), "en"),
    "This horse is no longer registered to you, so you can't cancel or reschedule this booking. Contact the stable.");
});

test("٢: المالك الحالي يلغي حجزه وينقله كما كان؛ والواجهة: «حجوزاتي» للمالك السابق تخفي «إلغاء» و«تغيير الموعد» بالدالة نفسها، ولا يرى سعد الحجز", () => {
  const { s, id } = booked(true);
  assert.equal(run(s, fahad, "booking.cancel", {}, id).bookings.find((b) => b.id === id)!.status, "cancelled");
  assert.equal(run(s, fahad, "booking.move", { date: "2027-01-03", time: "17:00" }, id).bookings.find((b) => b.id === id)!.status, "pending");
  const moved = edit(s, { ownerId: "saad", ownerTransfer: "move" }, "2026-12-10");
  const b = moved.bookings.find((x) => x.id === id)!;
  const fahadView = visibleState(moved, fahad);
  // إسطبلي (الجولة ٣٢، N-09، حكم المدير): الحجز المؤكد انتقل مع الخيل إلى سعد: لا يظهر لفهد، ويظهر لسعد حجزًا له (لا «تغيّر المالك»).
  // كان: [true, true, false] والحجز لا يُعرض لسعد. الدالة باقية في الواجهة للطلب المعلّق الذي يبقى باسم فهد.
  assert.deepEqual([fahadView.bookings.some((x) => x.id === id), bookingOwnerChanged(moved, b), bookingOwnerChanged(visibleState(moved, saad), b)], [false, false, false]);
  assert.equal(visibleState(moved, saad).bookings.some((x) => x.id === id), true, "الحجز يتبع الخيل إلى مالكه الجديد");
  const ui = readFileSync("src/services-ui.tsx", "utf8");
  assert.ok(ui.includes(`const notYours = !shown && OPEN_BOOKING.includes(b.status) && bookingOwnerChanged(state, b);`));
  assert.ok(ui.includes("const canCancel = !shown && !notYours &&") && ui.includes("{serverText(BOOKING_HORSE_NOT_YOURS)}"));
});

// ——— ٣: التأكيد يعيد شروط الخيل ———

test("٣ (Cx٨-٤): لا يُؤكَّد طلب لخيل خرج من الإسطبل، لأي عضو؛ والواجهة تعرض السبب بالدالة نفسها، ولا رسوم عدم حضور", () => {
  const { s, id } = booked(false, "2026-12-12");
  // إسطبلي (الجولة ٣٣، مراجعة ٦): الإخراج يلغي الطلب المعلّق بعد يوم الخروج بلا رسوم؛ شرط التأكيد يُختبر على طلب بقي معلّقًا من بيانات قبل الحكم.
  const exited = applyCommand(s, admin, { action: "horse.checkout", id: H, requestId: rid("out"), data: { exitDate: "2026-12-10", exitReason: "customer_request" } }, at("2026-12-10"));
  assert.equal(exited.bookings.find((x) => x.id === id)!.status, "cancelled");
  const out = { ...exited, bookings: exited.bookings.map((x) => x.id === id ? { ...x, status: "pending", horseLeft: undefined, cancelledByStaff: undefined } : x) } as State;
  const b = out.bookings.find((x) => x.id === id)!;
  const results = [result(() => run(out, employee, "booking.review", { decision: "confirm" }, id, "2026-12-11T09:00:00Z")),
    result(() => run(out, admin, "booking.review", { decision: "confirm" }, id, "2026-12-11T09:00:00Z")),
    bookingConfirmProblem(visibleState(out, employee), b), result(() => run(out, employee, "booking.review", { decision: "reject" }, id, "2026-12-11T09:00:00Z"))];
  seen("٣ [الموظف، مالك الإسطبل، الواجهة، الرفض]", results);
  assert.deepEqual(results, ["الخيل خارج الإسطبل", "الخيل خارج الإسطبل", "الخيل خارج الإسطبل", "قُبل"]);
  assert.equal(claim(out, "fahad", "2026-12-12"), 0);
});

test("٣: «ملك الإسطبل» لحجز برسوم لا يُؤكَّد (بيانات قديمة)، والحجز بلا رسوم يُؤكَّد؛ والإنشاء والتأكيد بدالة واحدة", () => {
  const { s, id } = booked(false);
  // بيانات قديمة: خيل صار «ملك الإسطبل» وعليه طلب برسوم (التحويل اليوم يمنعه، الإصلاح العاشر).
  const legacy = { ...s, horses: s.horses.map((h) => h.id === H ? { ...h, status: "private" } : h) } as State;
  assert.equal(result(() => run(legacy, admin, "booking.review", { decision: "confirm" }, id)), "الخيل ملك الإسطبل؛ لا يمكن احتساب رسوم الحجز عليه");
  assert.equal(bookingConfirmProblem(legacy, legacy.bookings.find((b) => b.id === id)!), "الخيل ملك الإسطبل؛ لا يمكن احتساب رسوم الحجز عليه");
  const free = { ...legacy, bookings: legacy.bookings.map((b) => b.id === id ? { ...b, price: 0 } : b) } as State;
  assert.equal(run(free, admin, "booking.review", { decision: "confirm" }, id).bookings.find((b) => b.id === id)!.status, "confirmed");
  assert.deepEqual([bookingHorseProblem({ id: "x", status: "archived" }, 0), bookingHorseProblem({ id: "x", status: "private" }, 150),
    bookingHorseProblem({ id: "x", status: "private" }, 0), bookingHorseProblem({ id: "x", status: "boarding" }, 150)],
  ["الخيل خارج الإسطبل", "الخيل ملك الإسطبل؛ لا يمكن احتساب رسوم الحجز عليه", "", ""]);
  // وطلب مالك سابق: السبب نفسه في الخادم والواجهة.
  const moved = edit(s, { ownerId: "saad", ownerTransfer: "move" }, "2026-12-10");
  assert.equal(bookingConfirmProblem(moved, moved.bookings.find((b) => b.id === id)!), BOOKING_OWNER_CHANGED);
  const src = readFileSync("functions/src/service-commands.ts", "utf8");
  assert.ok(src.includes("const horseProblem = bookingHorseProblem(find(s, \"horses\", booker.horseId), price);"));
  assert.ok(src.includes("const confirmProblem = bookingConfirmProblem(s, b);"));
  assert.ok(readFileSync("src/services-ui.tsx", "utf8").includes(`const confirmProblem = b.status === "pending" ? bookingConfirmProblem(state, b) : "";`));
});
