// إسطبلي (الجولة ٣١، مراجعة، الدورة التاسعة): هجوم مستقل على الإصلاح الحادي عشر (7f22ac5..cd5dafe) وتفاعله مع الإصلاحات ٨ إلى ١٠.
// إسطبلي (D-021، ٢١ ديسمبر): تغيير مالك خيل عليه مبلغ أو حجز صار يطلب اختيار مالك الإسطبل؛ الاختبار يرسل «move» (المبلغ ينتقل)، وهو السلوك اللي يتأكد منه.
// أوامر الخادم نفسها (applyCommand)، وما يعرضه النموذج (src/billing-start) وما تعرضه «حجوزاتي» وصف الإدارة (bookingOwnerChanged
// وbookingConfirmProblem على حالة العضو). الأرقام في سطور [r31-p9].
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emptyState, visibleState, type Actor, type Row, type State } from "../functions/src/domain";
import { applyNow as applyCommand } from "./ownership";
import { applyBeforeC39 } from "./round32-s-legacy-owner-booking";
import { horseAccount } from "../functions/src/accounts";
import { bookingPolicy } from "../functions/src/services";
import { needs } from "../functions/src/operate-needs";
import { BOOKING_HORSE_NOT_YOURS, BOOKING_OWNER_CHANGED, bookingConfirmProblem, bookingOwnerChanged } from "../functions/src/service-commands";
import { horseFormCheck } from "../src/billing-start";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const fahad: Actor = { uid: "u_fahad", role: "owner", displayName: "فهد", ownerRecordId: "fahad" };
const fahadAgent: Actor = { uid: "u_fahad_agent", role: "viewer", displayName: "وكيل فهد", ownerRecordId: "fahad" };
const saad: Actor = { uid: "u_saad", role: "owner", displayName: "سعد", ownerRecordId: "saad" };
const saadAgent: Actor = { uid: "u_saad_agent", role: "viewer", displayName: "وكيل سعد", ownerRecordId: "saad" };
const visitor: Actor = { uid: "v_p9", role: "visitor", displayName: "زائر" };
const at = (day: string) => day + "T09:00:00Z";
const H = "p9_horse";
const seen = (label: string, value: unknown) => console.log(`[r31-p9] ${label}: ${JSON.stringify(value)}`);
const stable = () => Object.assign(emptyState(), { owners: [{ id: "fahad", displayName: "فهد" }, { id: "saad", displayName: "سعد" }] }) as State;
const horseData = (data: Record<string, unknown> = {}) => ({ name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-12-01",
  dueDate: "2026-12-01", boardingFee: 600, billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...data });
const add = (s: State, data: Record<string, unknown>, now: string, actor = admin) =>
  applyCommand(s, actor, { action: "horse.save", requestId: H, data: horseData(data) }, now);
const horse = (s: State, id = H) => s.horses.find((x) => x.id === id)!;
let seq = 0;
const rid = (p: string) => `p9_${p}_${++seq}`;
const values = (s: State, data: Record<string, unknown>) => {
  const { boardingHistory: _h, accountCycles: _c, priorBoarding: _p, openingBalance: _o, ...h } = horse(s) as Row;
  return { ...h, ...data };
};
/** تعديل خيل في لحظة (UTC)؛ الخادم يأخذ اليوم بتوقيت الرياض (businessDay). */
const edit = (s: State, data: Record<string, unknown>, now: string, actor = admin) =>
  applyCommand(s, actor, { action: "horse.save", id: H, requestId: rid("edit"), data: values(s, data) }, now);
const result = (fn: () => unknown) => { try { fn(); return "قُبل"; } catch (e) { return (e as Error).message; } };
const recorded = (amount: string) => `هذا التعديل يغيّر مبلغًا مسجّلًا في كشف الحساب (${amount} ر.س). اطلب من مالك الإسطبل أو نائبه إجراءه.`;
const items = (s: State, day: string) => horseAccount(s, horse(s), day).items.map((i) => [i.id, i.amount, i.dueDate]);
const claim = (s: State, owner: string, day: string) => Math.round(s.horses.filter((h) => h.ownerId === owner)
  .reduce((n, h) => n + horseAccount(s, h, day, "2027-01-31").items.reduce((m, i) => m + i.remaining, 0), 0) * 100) / 100;
let n = 0;
// إسطبلي (الجولة ٣٢، C-39، الصف 177): مالك الخيل لا ينشئ حجزًا بعد الآن؛ طلباته في هذه الاختبارات حجوزات سابقة تُبنى كما كان يحفظها
// الخادم (applyBeforeC39 في round32-s-legacy-owner-booking.ts). بقية الأوامر كما هي.
const run = (s: State, a: Actor, action: string, data: Record<string, any> = {}, id?: string, now = "2026-12-10T09:00:00Z") =>
  applyBeforeC39(s, a, { action, requestId: `p9_b_${++n}`, id, data: action === "booking.create" && !("expectedPolicy" in data)
    ? { ...data, expectedPolicy: bookingPolicy(s.services.find((x) => x.id === data.serviceId)!, Number(data.expectedPrice || 0), data.who === "visitor" || a.role === "visitor" ? "visitor" : "owner").text } : data }, now);
const ride = { kind: "booking", name: "ركوب الخيل", description: "", visitorPrice: 150, ownerPrice: 150, ownerFree: false,
  duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "16:00", to: "20:00", capacity: 3, policy: { freeHours: 12, noShow: "percent", percent: 50 } };
/** خيل فهد بلا أي بند (إيواء 0 من يناير)، وخدمة «ركوب» 150، وطلب حجز من فهد. */
const booked = (confirm: boolean, date = "2027-01-02") => {
  let s = add(stable(), { boardingFee: 0, dueDate: "2027-01-01" }, at("2026-12-01"));
  s = applyCommand(s, admin, { action: "service.save", requestId: "p9_svc_ride", data: ride }, at("2026-12-01"));
  s = run(s, fahad, "booking.create", { serviceId: "p9_svc_ride", horseId: H, date, time: "17:00", acceptPolicy: true, expectedPrice: 150 });
  const id = s.bookings[s.bookings.length - 1].id as string;
  if (confirm) s = run(s, admin, "booking.review", { decision: "confirm" }, id);
  return { s, id };
};
const status = (s: State, id: string) => s.bookings.find((b) => b.id === id)!.status;

// ——— ١: dueCents (حلّ الموعد داخل قاعدة الموظف) ———

// إسطبلي (الجولة ٣١، مراجعة، الدورة التاسعة): صنف ٢ (رقم في رسالة رفض، والحفظ مرفوض كما يجب؛ لا مبلغ ولا تقرير يتغير)، فعُلِّم todo
// إسطبلي (الجولة ٣٢، N-07): أُصلح (أكبر الفرقين في statementChange)، فأُزيل todo.
// إلى أن يُصلح في الجولة ٣٢ (صف N-07).
test("د٩-١ (عيب، صنف ٢): بند تغيّر مبلغه وانتقل معًا من «حلّ موعده» إلى «لم يحل»: رقم الرفض فرق المبلغ (212.90) لا ما انتقل (600)، والتحذير 600", () => {
  // «بعدد أيام الإقامة» و«أول كل شهر»، دخل 1 ديسمبر: ديسمبر 600 حلّ موعده يوم 1. في 10 ديسمبر يصحّح الموظف الدخول إلى 12 ديسمبر:
  // ديسمبر يصير 387.10 (20 يومًا من 31) وموعده 12 ديسمبر، فالمستحق اليوم 600 ← 0.
  const s = add(stable(), { paymentTiming: "start", billingPolicy: "per_day" }, at("2026-12-01"));
  const later = { entryDate: "2026-12-12", dueDate: "2026-12-12" };
  const server = result(() => edit(s, later, at("2026-12-10"), employee));
  const form = horseFormCheck(s, values(s, later), "2026-12-10", "employee");
  const owner = horseFormCheck(s, values(s, later), "2026-12-10", "admin");
  const after = items(edit(s, later, at("2026-12-10")), "2026-12-10");
  seen("د٩-١ [قبل؛ بعد (حفظ مالك الإسطبل)؛ رفض الخادم؛ النموذج (موظف): الرفض والتحذير؛ تحذير مالك الإسطبل]",
    [items(s, "2026-12-10"), after, server, form.problem, form.warning, owner.warning]);
  // الحقائق: البند حلّ موعده 600 فصار 387.10 لم يحل؛ والرفض قائم (لا يُحفظ)؛ والتحذير الذي يراه مالك الإسطبل يقول 600.
  assert.deepEqual(items(s, "2026-12-10"), [["boarding_2026-12-01", 600, "2026-12-01"]]);
  assert.deepEqual(after, [["boarding_2026-12-12", 387.1, "2026-12-12"]]);
  assert.ok(owner.warning.includes("600"), owner.warning);
  assert.notEqual(server, "قُبل");
  // المتوقع (القاعدة ٣: «بالرقم نفسه الذي يعرضه التحذير»، وتقرير الإصلاح الحادي عشر: «رقم الرفض = رقم التحذير»): 600.00. الفعلي 212.90،
  // لأن statementChange يأخذ فرق المبلغ أولًا ولا ينظر في dueCents إلا إن كان الفرق صفرًا (`||`). الإصلاح: الأكبر من الفرقين (Math.max).
  assert.equal(server, recorded("600.00"));
  assert.equal(form.problem, recorded("600.00"));
});

test("د٩-٢ (سليم): حدّ اليوم بتوقيت الرياض: بند موعده اليوم «حلّ موعده»؛ 22:30 UTC من 9 ديسمبر هو 10 ديسمبر في الرياض", () => {
  const s = add(stable(), { paymentTiming: "start", entryDate: "2026-12-10", dueDate: "2026-12-10" }, at("2026-12-01"));
  const later = { entryDate: "2026-12-11", dueDate: "2026-12-11" };
  const out = [result(() => edit(s, later, "2026-12-09T22:30:00Z", employee)), // الرياض 10 ديسمبر 01:30: البند حلّ موعده اليوم
    result(() => edit(s, later, "2026-12-09T20:30:00Z", employee)), // الرياض 9 ديسمبر 23:30: لم يحل قبل ولا بعد
    horseFormCheck(s, values(s, later), "2026-12-10", "employee").problem,
    result(() => edit(s, later, "2026-12-09T22:30:00Z"))];
  seen("د٩-٢ [بند 10 ديسمبر ← 11: الرياض 10 ديسمبر، الرياض 9 ديسمبر، النموذج يوم 10، مالك الإسطبل]", [items(s, "2026-12-10"), out]);
  assert.deepEqual(out, [recorded("600.00"), "قُبل", recorded("600.00"), "قُبل"]);
  // والإخراج بتاريخ اليوم بتوقيت الرياض معفى (19 ديسمبر 22:00 UTC = 20 ديسمبر)، «بعدد أيام الإقامة» يتغير مبلغه فيه.
  const d = add(stable(), { billingPolicy: "per_day" }, at("2026-12-01"));
  const exit = (exitDate: string, now: string) => result(() => applyCommand(d, employee, { action: "horse.checkout", id: H, requestId: rid("out"),
    data: { exitDate, exitReason: "customer_request" } }, now));
  const exits = [exit("2026-12-20", "2026-12-19T22:00:00Z"), exit("2026-12-19", "2026-12-19T22:00:00Z")];
  seen("د٩-٢ [الإخراج: اليوم بالرياض، أمس بالرياض]", exits);
  assert.equal(exits[0], "قُبل");
  assert.ok(exits[1].startsWith("هذا التعديل يغيّر مبلغًا مسجّلًا"), exits[1]);
});

test("د٩-٣ (سليم): تعديلات الموظف المشروعة يوم يحلّ الموعد نفسه (بنود موعدها اليوم)، وعلى حدّ الشهر بتوقيت الرياض، تُقبل والكشف كما هو", () => {
  // «أول كل شهر»: ديسمبر 600 موعده 1 ديسمبر = اليوم. ومصروف على المالك 300 وخدمة مسجلة اليوم.
  let s = add(stable(), { paymentTiming: "start" }, at("2026-12-01"));
  s = applyCommand(s, admin, { action: "service.save", requestId: "p9_svc_shoe", data: { kind: "horse", name: "حدوة", billing: "per_use", unit: "session", price: 80, description: "" } }, at("2026-12-01"));
  s = applyCommand(s, employee, { action: "expense.save", requestId: "p9_vet", data: { name: "بيطري", cost: 300, frequency: "once", allocationScope: "selected",
    horseIds: [H], expenseKind: "operating", chargedTo: "owner", incurredAt: "2026-12-01" } }, at("2026-12-01"));
  s = applyCommand(s, employee, { action: "service.record", requestId: "p9_rec", data: { serviceId: "p9_svc_shoe", horseId: H, date: "2026-12-01", quantity: 1, expectedUnitPrice: 80 } }, at("2026-12-01"));
  const before = items(s, "2026-12-01");
  const edits: Record<string, Record<string, unknown>> = { name: { name: "نجمة الشمال" }, notes: { notes: "فحص" }, status: { status: "boarding_breeding" },
    fee: { boardingFee: 700, feeFromMonth: "2027-01" } };
  const out: Record<string, string> = {};
  for (const [k, data] of Object.entries(edits)) {
    try {
      const after = edit(s, data, at("2026-12-01"), employee);
      out[k] = JSON.stringify(items(after, "2026-12-01")) === JSON.stringify(before) ? "قُبل، الكشف كما هو" : "قُبل وتغيّر الكشف: " + JSON.stringify(items(after, "2026-12-01"));
    } catch (e) { out[k] = (e as Error).message; }
  }
  // حدّ الشهر: «آخر كل شهر»، 31 ديسمبر 21:30 UTC = 1 يناير في الرياض. ديسمبر حلّ موعده (31 ديسمبر) قبل التعديل وبعده.
  const e = add(stable(), {}, at("2026-12-01"));
  const edge = [result(() => edit(e, { name: "نجمة" + "٢" }, "2026-12-31T21:30:00Z", employee)),
    result(() => edit(e, { boardingFee: 650, feeFromMonth: "2027-02" }, "2026-12-31T21:30:00Z", employee))];
  seen("د٩-٣ [الكشف؛ النتائج؛ حدّ الشهر: الاسم، رسوم من فبراير]", [before, out, edge]);
  assert.equal(before.length, 3);
  for (const k of Object.keys(edits)) assert.equal(out[k], "قُبل، الكشف كما هو", k);
  assert.deepEqual(edge, ["قُبل", "قُبل"]);
});

// ——— ٢: BOOKING_HORSE_NOT_YOURS ———

// إسطبلي (الجولة ٣٢، N-09، حكم المدير «الحجز يتبع الخيل»): الحجز المؤكد ينتقل مع الخيل، فوكيل المالك الجديد يراه ويديره كحجز لخيل سعد.
// كان: «وكيل المالك الجديد لا يلغي ولا يرى حجز فهد» (["يمكنك إلغاء حجوزاتك فقط", "يمكنك تعديل حجوزاتك فقط", false]).
test("د٩-٤ (بحكم N-09): وكيل المالك الجديد يرى الحجز الذي انتقل مع الخيل ويديره؛ وبعد عودة الخيل إلى فهد يلغي هو ووكيله، والرسوم 75 على فهد و0 على سعد", () => {
  const { s, id } = booked(true);
  const moved = edit(s, { ownerId: "saad", ownerTransfer: "move" }, at("2026-12-10"));
  const late = "2027-01-02T09:00:00Z";
  const byNew = [result(() => run(moved, saadAgent, "booking.cancel", { expectedFee: 75 }, id, late)), result(() => run(moved, saadAgent, "booking.move", { date: "2027-01-03", time: "17:00" }, id)),
    visibleState(moved, saadAgent).bookings.some((b) => b.id === id)];
  const back = edit(moved, { ownerId: "fahad", ownerTransfer: "move" }, at("2026-12-10"));
  const b = back.bookings.find((x) => x.id === id)!;
  const ui = [bookingOwnerChanged(visibleState(back, fahad), b), bookingOwnerChanged(visibleState(back, fahadAgent), b)];
  const agentMove = run(back, fahadAgent, "booking.move", { date: "2027-01-03", time: "17:00" }, id);
  const cancelled = run(back, fahad, "booking.cancel", { expectedFee: 75 }, id, late);
  const owners = [claim(cancelled, "fahad", "2027-01-02"), claim(cancelled, "saad", "2027-01-02")];
  seen("د٩-٤ [وكيل سعد: إلغاء، نقل، يراه؛ بعد العودة: الواجهة فهد/وكيله؛ نقل الوكيل؛ إلغاء فهد متأخرًا: الحالة؛ فهد/سعد]",
    [byNew, ui, status(agentMove, id), status(cancelled, id), owners]);
  assert.deepEqual(byNew, ["قُبل", "قُبل", true]);
  assert.deepEqual(ui, [false, false]);
  assert.equal(status(agentMove, id), "pending");
  assert.equal(status(cancelled, id), "late_cancelled");
  assert.deepEqual(owners, [75, 0]);
});

test("د٩-٥ (سليم): حجز الزائر لا يتأثر بنقل الخيل (إلغاء وتغيير موعد وتأكيد، والواجهة)، ومالك خيل خرج من الإسطبل ما زال يملكه يلغي طلبه", () => {
  const { s, id } = booked(false, "2026-12-12");
  let t = run(s, visitor, "booking.create", { serviceId: "p9_svc_ride", date: "2027-01-03", time: "17:00", acceptPolicy: true, expectedPrice: 150 });
  const vid = t.bookings[t.bookings.length - 1].id as string;
  t = edit(t, { ownerId: "saad", ownerTransfer: "move" }, at("2026-12-10"));
  const vb = t.bookings.find((x) => x.id === vid)!;
  const visitorSide = [bookingOwnerChanged(visibleState(t, visitor), vb), bookingConfirmProblem(t, vb),
    status(run(t, admin, "booking.review", { decision: "confirm" }, vid), vid),
    status(run(t, visitor, "booking.move", { date: "2027-01-04", time: "17:00" }, vid), vid),
    status(run(t, visitor, "booking.cancel", {}, vid), vid)];
  // خيل فهد خرج من الإسطبل (ما زال باسمه) وعليه طلب معلّق: يلغيه فهد، والواجهة تعرض «إلغاء» (الخيل في حالته).
  // إسطبلي (الجولة ٣٣، مراجعة ٦): الإخراج نفسه يلغي الطلب المعلّق بعد يوم الخروج بلا رسوم (horseLeft)؛ وما كان يُختبر هنا يبقى على
  // طلب بقي معلّقًا من بيانات قبل الحكم (legacy).
  const exited = applyCommand(s, admin, { action: "horse.checkout", id: H, requestId: rid("out"), data: { exitDate: "2026-12-10", exitReason: "customer_request" } }, at("2026-12-10"));
  assert.deepEqual([exited.bookings.find((x) => x.id === id)!.status, exited.bookings.find((x) => x.id === id)!.horseLeft], ["cancelled", true]);
  const out = { ...exited, bookings: exited.bookings.map((b) => b.id === id ? { ...b, status: "pending", horseLeft: undefined, cancelledByStaff: undefined } : b) } as State;
  const fb = out.bookings.find((x) => x.id === id)!;
  const archived = [visibleState(out, fahad).horses.some((h) => h.id === H), bookingOwnerChanged(visibleState(out, fahad), fb),
    status(run(out, fahad, "booking.cancel", {}, id, "2026-12-11T09:00:00Z"), id)];
  seen("د٩-٥ [زائر: الواجهة، سبب منع التأكيد، تأكيد، نقل، إلغاء؛ خيل خارج الإسطبل: في حالة فهد، الواجهة، إلغاء فهد]", [visitorSide, archived]);
  assert.deepEqual(visitorSide, [false, "", "confirmed", "pending", "cancelled"]);
  assert.deepEqual(archived, [true, false, "cancelled"]);
});

// ——— ٣: bookingHorseProblem / bookingConfirmProblem ———

test("د٩-٦ (سليم): بعد استعادة الخيل يُؤكَّد الطلب؛ وحجز الإدارة مؤكد عند إنشائه ولا يُنشأ لخيل خارج الإسطبل؛ وواجهة الإدارة = الخادم", () => {
  const { s, id } = booked(false, "2026-12-12");
  // إسطبلي (الجولة ٣٣، مراجعة ٦): الإخراج يلغي الطلب المعلّق بعد يوم الخروج؛ ما يُختبر هنا على طلب بقي معلّقًا من بيانات قبل الحكم.
  const exited = applyCommand(s, admin, { action: "horse.checkout", id: H, requestId: rid("out"), data: { exitDate: "2026-12-10", exitReason: "customer_request" } }, at("2026-12-10"));
  assert.equal(exited.bookings.find((b) => b.id === id)!.status, "cancelled");
  const out = { ...exited, bookings: exited.bookings.map((b) => b.id === id ? { ...b, status: "pending", horseLeft: undefined, cancelledByStaff: undefined } : b) } as State;
  const back = applyCommand(out, admin, { action: "horse.restore", id: H, requestId: rid("back"), data: { entryDate: "2026-12-11" } }, at("2026-12-11"));
  const fb = (x: State) => x.bookings.find((b) => b.id === id)!;
  const res = [bookingConfirmProblem(visibleState(out, employee), fb(out)), bookingConfirmProblem(visibleState(back, employee), fb(back)),
    status(run(back, employee, "booking.review", { decision: "confirm" }, id, "2026-12-11T09:00:00Z"), id),
    result(() => run(out, employee, "booking.create", { serviceId: "p9_svc_ride", horseId: H, date: "2026-12-13", time: "17:00", acceptPolicy: true, expectedPrice: 150 }, undefined, "2026-12-11T09:00:00Z"))];
  const made = run(back, employee, "booking.create", { serviceId: "p9_svc_ride", horseId: H, date: "2026-12-13", time: "17:00", acceptPolicy: true, expectedPrice: 150 }, undefined, "2026-12-11T09:00:00Z");
  const mb = made.bookings[made.bookings.length - 1];
  seen("د٩-٦ [الواجهة: خارج، بعد الاستعادة؛ تأكيد بعد الاستعادة؛ إنشاء الإدارة لخيل خارج؛ حجز الإدارة: الحالة، سبب منع التأكيد]",
    [res, mb.status, bookingConfirmProblem(made, mb)]);
  assert.deepEqual(res, ["الخيل خارج الإسطبل", "", "confirmed", "الخيل خارج الإسطبل"]);
  assert.equal(mb.status, "confirmed");
  assert.equal(bookingConfirmProblem(made, mb), "");
  // طلب مالك سابق يبقى بسببه هو (لا «خارج الإسطبل») حين يجتمع السببان.
  const both = applyCommand(edit(s, { ownerId: "saad", ownerTransfer: "move" }, at("2026-12-10")), admin, { action: "horse.checkout", id: H, requestId: rid("out"),
    data: { exitDate: "2026-12-10", exitReason: "customer_request" } }, at("2026-12-10"));
  assert.equal(bookingConfirmProblem(both, fb(both)), BOOKING_OWNER_CHANGED);
});

// ——— ٤: قراءة الخيل في needs، وما يُعاد للعضو ———

test("د٩-٧ (سليم): قراءة الخيل الجديدة في الإلغاء وتغيير الموعد لا تعيد للعضو شيئًا ولا تُكتب؛ والرد { ok: true } وحده", () => {
  const { s, id } = booked(true);
  const after = run(s, fahad, "booking.cancel", {}, id);
  // الحالة بعد الأمر: الخيل كما قبله حرفيًا (لا كتابة على مجموعة horses).
  assert.equal(JSON.stringify(after.horses), JSON.stringify(s.horses));
  const moved = run(s, fahad, "booking.move", { date: "2027-01-03", time: "17:00" }, id);
  assert.equal(JSON.stringify(moved.horses), JSON.stringify(s.horses));
  assert.ok(needs["booking.cancel"].includes("horses") && needs["booking.move"].includes("horses"));
  // operate يعيد { ok: true } وحده؛ والرسالة الجديدة لا تذكر اسم المالك الجديد ولا أي رقم.
  const index = readFileSync("functions/src/index.ts", "utf8");
  assert.ok(index.includes("return { ok: true };"));
  assert.ok(!/saad|سعد|\d/.test(BOOKING_HORSE_NOT_YOURS));
  seen("د٩-٧ [الحاجات]", [needs["booking.cancel"], needs["booking.move"]]);
});
